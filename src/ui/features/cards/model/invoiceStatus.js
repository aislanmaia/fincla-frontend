import { canReconcile } from "../../clientView/viewedAccount.js";
import { toCents, currencyOf, fmtCents, ddmm, localDdmm, daysBetween, addDays, plural, ABSENT } from "./format.js";

/**
 * Fatura normalizada (a forma que toda regra de Cartões lê). Aceita a fatura do fio (`InvoiceResponse`, item de `history`),
 * a entrada de `by_invoice` ("overdue" = closed + is_overdue) e o item de `/overdue-invoices` (`amount`, sem `status`).
 *
 * O backend grava `status` "open" até pagar: o FE deriva a situação (mesmo padrão de `invoicesView.js`): paga se `paid`;
 * vencida se `is_overdue`; fechada se `closing_date` < hoje local (`today`); senão aberta. Sem `today`, vale o `status` do fio.
 * @returns {{year:number, month:number, status:'open'|'closed'|'paid', isOverdue:boolean, daysOverdue:number|null,
 *  closingDate:string|null, dueDate:string|null, paidDate:string|null, totalCents:number|null, currency:string|null, isEmpty:boolean}}
 */
export function toInvoice(raw, fallbackCurrency = null, { today = null } = {}) {
  const ref = raw?.invoice ?? raw ?? {};
  let year = raw?.year ?? ref.year ?? null;
  let month = raw?.month ?? ref.month ?? null;
  if (typeof month === "string" && month.includes("-")) [year, month] = month.split("-").map(Number);
  // /overdue-invoices só lista vencidas e não traz status nem is_overdue.
  const overdueItem = raw?.status === undefined && raw?.is_overdue === undefined && raw?.amount !== undefined && Number(raw?.days_overdue) > 0;
  const isOverdue = raw?.status === "overdue" || Boolean(raw?.is_overdue) || overdueItem;
  const total = raw?.total_amount ?? raw?.amount ?? null;
  const itemsCount = Number.isInteger(raw?.items_count) ? raw.items_count : null;
  const totalCents = toCents(total);
  const closingDate = raw?.closing_date ?? null;
  let status = raw?.status === "paid" ? "paid" : "open";
  if (status !== "paid" && (isOverdue || raw?.status === "closed" || (today && closingDate && closingDate <= today))) status = "closed";
  // `days_overdue` só vem de /overdue-invoices; a fatura avulsa e o histórico não trazem: conta do vencimento até o "hoje" local.
  const sinceDue = status !== "paid" && isOverdue && today && raw?.due_date ? daysBetween(raw.due_date, today) : null;
  const daysOverdue = Number.isFinite(raw?.days_overdue) ? raw.days_overdue : sinceDue != null && sinceDue > 0 ? sinceDue : null;
  return {
    year: year == null ? null : Number(year),
    month: month == null ? null : Number(month),
    status,
    isOverdue: status === "paid" ? false : isOverdue,
    daysOverdue,
    closingDate,
    dueDate: raw?.due_date ?? null,
    paidDate: raw?.paid_date ?? null,
    totalCents,
    currency: currencyOf(total, raw?.currency ?? fallbackCurrency),
    isEmpty: itemsCount === 0 || (itemsCount == null && totalCents === 0),
  };
}

const noValue = (inv) => inv.totalCents != null && inv.totalCents <= 0;

/** N16: situação da fatura. `kind`: paid · overdue · closed · open · empty (aberta sem lançamento) · no-value (fechada sem valor). */
export function invoiceSituation(inv, today) {
  if (inv.status === "paid") return { kind: "paid", label: "Paga", paidLabel: inv.paidDate ? `paga em ${ddmm(inv.paidDate)}` : null };
  if (inv.status === "closed") {
    if (noValue(inv)) return { kind: "no-value", label: "Sem valor a pagar" };
    if (inv.isOverdue) {
      return { kind: "overdue", label: inv.daysOverdue == null ? "Vencida" : `Vencida há ${plural(inv.daysOverdue, "dia", "dias")}` };
    }
    const toDue = daysBetween(today, inv.dueDate);
    if (toDue == null || toDue < 0) return { kind: "closed", label: "Fechada" };
    return { kind: "closed", label: toDue === 0 ? "Fechada · vence hoje" : `Fechada · vence em ${plural(toDue, "dia", "dias")}` };
  }
  if (inv.isEmpty) return { kind: "empty", label: "Sem compras neste ciclo" };
  const toClose = daysBetween(today, inv.closingDate);
  if (toClose == null || toClose <= 0) return { kind: "open", label: "Aberta" }; // no dia do fechamento a fatura já está fechada
  return { kind: "open", label: `Aberta · fecha em ${plural(toClose, "dia", "dias")}` };
}

const paidLineOf = (inv) => `${inv.paidDate ? `Paga em ${ddmm(inv.paidDate)}` : "Paga"} · ${fmtCents(inv.totalCents, inv.currency)}`;

/**
 * N17: barra do ciclo. `pace` = { cycleStart, cycleEnd } (`spending_pace`), ou null (sem métrica: sem barra).
 * Paga: a linha vira "Paga em DD/MM · R$ total".
 */
export function cycleBar(inv, pace, today) {
  if (inv.status === "paid") return { paidLine: paidLineOf(inv) };
  if (inv.status === "closed") {
    return { percent: 100, labels: ["ciclo encerrado", `${inv.isOverdue ? "venceu" : "vence"} ${ddmm(inv.dueDate)}`] };
  }
  const duration = daysBetween(pace?.cycleStart, pace?.cycleEnd);
  const elapsed = daysBetween(pace?.cycleStart, today);
  if (duration == null || elapsed == null) return { percent: null, labels: null };
  const total = duration + 1;
  const day = Math.min(total, Math.max(1, elapsed + 1));
  return { percent: Math.round((day / total) * 100), labels: [`abriu ${ddmm(pace.cycleStart)}`, `hoje · dia ${day} de ${total}`, `fecha ${ddmm(inv.closingDate ?? addDays(pace.cycleEnd, 1))}`] }; // "fecha" é sempre o closing_date (o ciclo termina um dia antes)
}

/** N17 (dentro do cartão): 3 marcos; sem `spending_pace` some o "Ciclo"; paga mostra só a linha "Paga em…". */
export function cycleMarkers(inv, pace) {
  if (inv.status === "paid") return { paidLine: paidLineOf(inv) };
  const items = [];
  if (pace?.cycleStart && pace?.cycleEnd) items.push(`Ciclo ${ddmm(pace.cycleStart)}–${ddmm(pace.cycleEnd)}`);
  items.push(`Fecha ${ddmm(inv.closingDate)}`, `Vence ${ddmm(inv.dueDate)}`);
  return { items };
}

/** N18: "31/10 a 30/11". */
export const cycleText = (start, end) => (start && end ? `${ddmm(start)} a ${ddmm(end)}` : null);

/** N19: "Marcar como paga" só em fechada/vencida não paga, com valor > 0 e cartão não arquivado. */
export function markPaidAvailability(inv, { archived = false, today = null } = {}) {
  const available = !archived && inv.status === "closed" && !noValue(inv);
  let hint = null;
  if (inv.status === "paid") hint = inv.paidDate ? `Paga em ${ddmm(inv.paidDate)}` : "Paga";
  else if (inv.status === "open") {
    const left = daysBetween(today, inv.closingDate);
    hint = left == null || left <= 0 ? null : `fecha em ${plural(left, "dia", "dias")}`;
  }
  return { available, hint };
}

/**
 * N65: situação da conferência a partir de `last_reconciliation` (a mais recente concluída; o BE decide qual).
 * `nunca` · `ok` (diferença 0) · `diferenca` (≠ 0) · `sem-valor` (diferença nula).
 */
export function reconciliationState(rec, fallbackCurrency = null) {
  if (!rec) return { kind: "nunca" };
  const date = localDdmm(rec.concluded_at);
  const cents = toCents(rec.final_difference);
  const currency = currencyOf(rec.final_difference, fallbackCurrency);
  if (cents == null) return { kind: "sem-valor", date, text: `Conciliada com a fatura do banco em ${date}`, tone: "mid" };
  if (cents === 0) return { kind: "ok", date, text: `✓ Conciliada com a fatura do banco em ${date}`, tone: "green" };
  const diff = Math.abs(cents);
  return {
    kind: "diferenca", date, differenceCents: diff, tone: "amber", actionLabel: "Ver diferença",
    text: `⚠ Diferença de ${fmtCents(diff, currency)} com a fatura do banco · conciliada em ${date}`,
  };
}

/** Todo "Conferir…" e "Ver diferença": papel que pode conferir E plano com `bulk_import` (hoje todos têm). */
export const canConferir = ({ role, hasBulkImport = true }) => Boolean(canReconcile(role)) && Boolean(hasBulkImport);

/** N66: o aviso "A fatura fechou" e o botão "Conciliar fatura". */
export function showCloseNotice({ invoice, rec, role, hasBulkImport = true, archived = false }) {
  return !archived && invoice.status === "closed" && !noValue(invoice) && rec.kind === "nunca" && canConferir({ role, hasBulkImport });
}

const CONFERIR_LINK = "Conciliar com a fatura do banco ›";
const CONFERIR_FULL = "Conciliar com a fatura do banco";

/**
 * N20 (dentro) e N21 (card da tela inicial, `surface: "home"`): o que a fatura oferece por situação, conferência e papel.
 * `lastReconciliation` = `last_reconciliation` da fatura (BE-15): `null` = nunca conferida; AUSENTE (`undefined`) = desconhecido (§5),
 * sem aviso nem selo, só o link "Conciliar…" (nunca afirma "não conciliada"). Só descreve; quem desenha decide o layout.
 */
export function invoiceActions({ invoice, today, role, hasBulkImport = true, archived = false, lastReconciliation, surface = "inside", isMobile = false }) {
  const none = { situation: invoice.status, notice: false, conferir: null, seal: null, paidBadge: false, paidLine: null, markPaid: false, hint: null, unarchive: false, links: [], menu: { conferirLabel: null, undoPayment: false } };
  if (archived) return { ...none, unarchive: true };

  const unknown = lastReconciliation === undefined;
  const rec = reconciliationState(lastReconciliation ?? null, invoice.currency);
  const can = canConferir({ role, hasBulkImport });
  const paid = invoice.status === "paid";
  const open = invoice.status === "open";
  const out = {
    ...none,
    menu: { conferirLabel: can ? (rec.kind === "nunca" ? CONFERIR_FULL : "Conciliar novamente") : null, undoPayment: paid },
    seal: rec.kind === "nunca" ? null : { kind: rec.kind, text: rec.text, tone: rec.tone, clickable: can, actionLabel: can && rec.kind === "diferenca" ? rec.actionLabel : null },
  };

  if (paid) {
    out.paidBadge = true;
    out.paidLine = paidLineOf(invoice);
  } else if (open) {
    if (can && rec.kind === "nunca") out.conferir = { kind: "link", label: CONFERIR_LINK };
    else out.hint = markPaidAvailability(invoice, { today }).hint;
  } else {
    out.markPaid = markPaidAvailability(invoice).available;
    const wouldNotice = showCloseNotice({ invoice, rec, role, hasBulkImport, archived });
    out.notice = wouldNotice && !unknown;
    if (out.notice) out.conferir = { kind: "button", label: isMobile ? "Conciliar fatura" : CONFERIR_FULL };
    else if (wouldNotice && unknown) out.conferir = { kind: "link", label: CONFERIR_LINK };
  }

  if (surface === "home") {
    if (isMobile && (open || paid)) {
      // TI.57: no celular, fatura aberta ou paga só leva a "Ver fatura".
      return { ...out, conferir: null, seal: null, hint: null, links: ["Ver fatura"] };
    }
    out.links = isMobile ? (out.conferir || out.markPaid ? [] : ["Ver fatura"]) : ["Ver extrato", "+ Lançar compra"];
  }
  return out;
}

export { ABSENT };
