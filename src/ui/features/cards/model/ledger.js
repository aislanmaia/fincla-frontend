import { toCents, currencyOf, fmtCents, ddmm, parseYmd, addDays, daysBetween, monthName, plural } from "./format.js";
import { totalsByCurrency, formatTotals } from "./currencyTotals.js";

const pad = (n) => String(n).padStart(2, "0");
const mondayOf = (ymd) => {
  const p = parseYmd(ymd);
  const dow = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay(); // 0 = domingo
  return addDays(ymd, -((dow + 6) % 7));
};
const rangeLabel = (a, b) => {
  if (a === b) return ddmm(a);
  const pa = parseYmd(a);
  const pb = parseYmd(b);
  return pa.m === pb.m ? `${pad(pa.d)}–${pad(pb.d)}/${pad(pb.m)}` : `${ddmm(a)}–${ddmm(b)}`;
};

/**
 * N31: saídas por semana de UMA fatura. Semanas ISO (seg–dom) cortadas nas pontas do ciclo; a de hoje é "em curso".
 * `byWeek` = `breakdown.by_week[]` ({ week_start, amount }); semana do ciclo sem compra = R$ 0,00 conhecido (T122).
 * Várias faturas ou `byWeek` ainda não carregado → null; lista vazia → T152.
 */
export function cycleWeeks({ cycleStart, cycleEnd, today, byWeek, invoiceCount = 1, currency }) {
  if (invoiceCount > 1 || !Array.isArray(byWeek) || !parseYmd(cycleStart) || !parseYmd(cycleEnd)) return null;
  if (byWeek.length === 0) return { empty: true, emptyText: "Nenhuma compra no ciclo.", weeks: [] };
  // Semana E moeda: valor em outra moeda nunca sobrescreve (nem soma com) o da moeda do cartão.
  // Sem a moeda do cartão, vale a moeda do primeiro Money (cada Money mantém a sua).
  const cur = currency ?? byWeek.map((w) => currencyOf(w.amount)).find(Boolean) ?? null;
  const byStart = new Map();
  for (const w of byWeek) {
    if (currencyOf(w.amount, cur) !== cur) continue;
    const c = toCents(w.amount);
    byStart.set(w.week_start, c == null || byStart.get(w.week_start) === null ? null : (byStart.get(w.week_start) ?? 0) + c);
  }
  const weeks = [];
  for (let monday = mondayOf(cycleStart); monday <= cycleEnd; monday = addDays(monday, 7)) {
    const start = monday < cycleStart ? cycleStart : monday;
    const sunday = addDays(monday, 6);
    const end = sunday > cycleEnd ? cycleEnd : sunday;
    const inProgress = today >= start && today <= end;
    const cents = byStart.has(monday) ? byStart.get(monday) : 0;
    weeks.push({ weekStart: monday, start, end, label: `${inProgress ? "em curso " : ""}${rangeLabel(start, end)}`, rangeLabel: rangeLabel(start, end), inProgress, cents, valueText: fmtCents(cents, cur) });
  }
  const max = Math.max(0, ...weeks.map((w) => w.cents ?? 0));
  return { empty: false, weeks: weeks.map((w) => ({ ...w, heightPct: max > 0 && w.cents != null ? (w.cents / max) * 100 : 0 })) };
}

/** N32: grupo "Parcelas desta fatura" — só com UMA fatura e sem busca. */
export function installmentGroup({ rows, invoiceCount, searching }) {
  if (invoiceCount !== 1 || searching) return null;
  const installments = (rows ?? []).filter((r) => r.total_installments >= 2);
  if (installments.length === 0) return null;
  const rest = (rows ?? []).filter((r) => !(r.total_installments >= 2));
  const total = formatTotals(totalsByCurrency(installments.map((r) => ({ amount: r.amount, currency: r.currency }))));
  return { label: `Parcelas desta fatura · ${plural(installments.length, "item", "itens")} · ${total}`, installments, rest };
}

/** N32: compras agrupadas por dia, na ordem em que cada dia aparece. */
export function groupByDay(rows) {
  const groups = [];
  const index = new Map();
  for (const r of rows ?? []) {
    if (!index.has(r.date)) {
      index.set(r.date, groups.length);
      groups.push({ date: r.date, rows: [] });
    }
    groups[index.get(r.date)].rows.push(r);
  }
  return groups;
}

/** N33: status do Extrato — vazio por padrão; nunca "A pagar"/"Paga". */
export function rowStatus({ type, value, refunds_summary: refunds, movedToMonth }) {
  if (type === "refund") return "Estorno";
  if (refunds && refunds.count > 0) {
    const refunded = toCents(refunds.total_value);
    const bought = toCents(value);
    // Valor do estorno desconhecido: sem selo (nunca "Estornada" por suposição).
    if (refunded != null && bought != null) return refunded < Math.abs(bought) ? "Estorno parcial" : "Estornada";
  }
  if (movedToMonth) return `Movida para ${monthName(movedToMonth)}`;
  return "";
}

/** N34: busca em todas as faturas (ignora o recorte); da atalho de "Mudou" fica na fatura de origem. */
export function searchScope({ text, invoiceId = null, restrictToInvoice = false }) {
  const description = String(text ?? "").trim();
  if (!description) return { description: null, invoiceId, chipMuted: false, invoicePerRow: false };
  if (restrictToInvoice) return { description, invoiceId, chipMuted: false, invoicePerRow: false };
  return { description, invoiceId: null, chipMuted: true, invoicePerRow: true };
}

export const rowInvoiceLabel = (row) => (row?.invoice ? `Fatura de ${monthName(row.invoice.month)}` : null);

/** N35: clicar filtra, clicar de novo tira; categoria e semana somam. */
export function toggleFilter(filters, { type, value }) {
  const key = type === "category" ? "categoryId" : "weekStart";
  if (filters[key] === value) return { ...filters, [key]: null, last: null };
  return { ...filters, [key]: value, last: type };
}
/** N35: "Limpar N" tira os filtros e mantém a fatura. */
export const clearFilters = (filters) => ({ invoiceId: filters.invoiceId ?? null, categoryId: null, weekStart: null, last: null });
export const activeFilterCount = (filters) => (filters.categoryId ? 1 : 0) + (filters.weekStart ? 1 : 0);

/** N35: "4 lançamentos · R$ 509,15 de R$ 1.638,25". */
export function filterSummary({ count, shownCents, totalCents, currency }) {
  return `${plural(count, "lançamento", "lançamentos")} · ${fmtCents(shownCents, currency)} de ${fmtCents(totalCents, currency)}`;
}
/** N35: o card clicado mantém as opções (a escolhida marcada); o outro mostra o recorte. */
export function cardModes({ last = null }) {
  if (last === "category") return { categories: "options", weeks: "recorte" };
  if (last === "week") return { categories: "recorte", weeks: "options" };
  return { categories: "options", weeks: "options" };
}
/** N35 (celular): aviso ao tocar. */
export const filterNotice = ({ categoryName, weekLabel }) => (categoryName ? `Mostrando só ${categoryName}` : `Mostrando só a semana ${weekLabel}`);
