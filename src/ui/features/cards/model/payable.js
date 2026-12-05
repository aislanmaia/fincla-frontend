import { toCents, fmtCents, ddmm, daysBetween, plural, monthName, compareInvoice, shortMonthYear, ABSENT } from "./format.js";
import { totalsByCurrency, formatTotals } from "./currencyTotals.js";
import { cardShortName } from "./cardLabels.js";

const isActive = (card) => card?.archived_at == null;
const isUnpaid = (inv) => inv && inv.status !== "paid";
const byDue = (a, b) => String(a.dueDate).localeCompare(String(b.dueDate)) || compareInvoice(a, b);
const sameInvoice = (a, b) => a.year === b.year && a.month === b.month;

/** N10: fatura em foco = vencida mais antiga; senão fechada não paga mais antiga; senão aberta; senão nenhuma. */
export function focusInvoice(invoices) {
  const unpaid = (invoices ?? []).filter(isUnpaid);
  const overdue = unpaid.filter((i) => i.status === "closed" && i.isOverdue).sort(byDue);
  if (overdue.length) return overdue[0];
  const closed = unpaid.filter((i) => i.status === "closed").sort(compareInvoice);
  if (closed.length) return closed[0];
  const open = unpaid.filter((i) => i.status === "open").sort(compareInvoice);
  return open[0] ?? null;
}

const entryOf = (card, invoice) => ({
  cardId: card.id,
  cardName: cardShortName(card),
  color: card.color ?? null,
  currency: invoice.currency ?? card.currency ?? null,
  invoice,
});

/**
 * N11: "A pagar até DD/MM". `cards` = [{ card, focus, overdue: [...], unpaid: [...] }] (faturas normalizadas, `toInvoice`).
 * P = todas as vencidas ∪ os focos não pagos com total > 0 (total desconhecido entra como incompleto); arquivados fora.
 */
export function payableUntil(cards, { base = null } = {}) {
  const items = [];
  for (const { card, focus, overdue } of cards ?? []) {
    if (!isActive(card)) continue;
    const mine = [];
    for (const inv of overdue ?? []) if (isUnpaid(inv)) mine.push(inv);
    if (focus && isUnpaid(focus) && (focus.totalCents == null || focus.totalCents > 0) && !mine.some((m) => sameInvoice(m, focus))) mine.push(focus);
    for (const inv of mine) items.push(entryOf(card, inv));
  }
  if (items.length === 0) return null;
  items.sort((a, b) => byDue(a.invoice, b.invoice) || a.cardName.localeCompare(b.cardName));
  const dues = items.map((e) => e.invoice.dueDate).filter(Boolean).sort();
  const dueDate = dues[dues.length - 1] ?? null;
  const totals = totalsByCurrency(items.map((e) => ({ amount: e.invoice.totalCents == null ? null : e.invoice.totalCents / 100, currency: e.currency, owner: e.cardId })), { base });
  return {
    items,
    dueDate,
    count: items.length,
    totals,
    totalText: formatTotals(totals),
    label: `A pagar até ${ddmm(dueDate)} · ${plural(items.length, "fatura", "faturas")}`,
  };
}

/** N12: "+ R$ X · {cartão} · DD/MM (fatura de {mês}, ainda aberta)" das não pagas fora de P com vencimento depois de D. */
export function laterInvoices(cards, payable) {
  if (!payable?.dueDate) return { lines: [], extra: null };
  const inP = (cardId, inv) => payable.items.some((e) => e.cardId === cardId && sameInvoice(e.invoice, inv));
  const later = [];
  for (const { card, unpaid } of cards ?? []) {
    if (!isActive(card)) continue;
    for (const inv of unpaid ?? []) {
      if (!isUnpaid(inv) || inP(card.id, inv) || !inv.dueDate || inv.dueDate <= payable.dueDate) continue;
      if (inv.totalCents == null || inv.totalCents <= 0) continue;
      later.push(entryOf(card, inv));
    }
  }
  later.sort((a, b) => byDue(a.invoice, b.invoice) || a.cardName.localeCompare(b.cardName));
  const lines = later.slice(0, 2).map((e) => {
    const state = e.invoice.status === "open" ? "ainda aberta" : "fechada";
    return `+ ${fmtCents(e.invoice.totalCents, e.currency)} · ${e.cardName} · ${ddmm(e.invoice.dueDate)} (fatura de ${monthName(e.invoice.month)}, ${state})`;
  });
  const rest = later.length - 2;
  return { lines, extra: rest > 0 ? `+${plural(rest, "fatura aberta", "faturas abertas")} depois de ${ddmm(payable.dueDate)}` : null };
}

/** N13: barra dividida do "A pagar": uma barra por moeda (T115), um trecho por fatura, na ordem do vencimento. */
export function payBar(payable, { base = null } = {}) {
  if (!payable) return [];
  const byCurrency = new Map();
  for (const e of payable.items) {
    if (e.invoice.totalCents == null || !e.currency) continue;
    if (!byCurrency.has(e.currency)) byCurrency.set(e.currency, []);
    byCurrency.get(e.currency).push(e);
  }
  const bars = [...byCurrency].map(([currency, list]) => {
    const total = list.reduce((a, e) => a + e.invoice.totalCents, 0);
    return {
      currency,
      totalCents: total,
      segments: list.map((e) => ({
        cardId: e.cardId,
        year: e.invoice.year,
        month: e.invoice.month,
        name: e.cardName,
        color: e.color,
        cents: e.invoice.totalCents,
        widthPct: total > 0 ? (e.invoice.totalCents / total) * 100 : 0,
        valueText: fmtCents(e.invoice.totalCents, currency),
        caption: e.invoice.isOverdue ? "vencida" : ddmm(e.invoice.dueDate),
      })),
    };
  });
  bars.sort((a, b) => (a.currency === base ? -1 : b.currency === base ? 1 : a.currency.localeCompare(b.currency)));
  return bars;
}

const NO_NEXT = "Nenhum vencimento a caminho";

/**
 * N14 em campos (a regra num lugar só; `nextDue` é o texto dela): próximo vencimento = fatura não paga, não vencida, de cartão ativo, total > 0,
 * hoje ou depois. Empate no mesmo dia: o 1º por ordem de entrada, e `others` conta os demais.
 * Devolve `{ status: "none", text }` sem vencimento; senão `{ status: "ok", date: "DD/MM", dueDate: ISO, cardId, cardName,
 * amount: { amount: "100.00", currency }, amountCents, others }`. A moeda é a da fatura (nunca a de outro cartão); sem moeda conhecida, `currency: null`.
 */
export function nextDueParts(cards, today) {
  const cands = [];
  for (const { card, unpaid } of cards ?? []) {
    if (!isActive(card)) continue;
    for (const inv of unpaid ?? []) {
      if (!isUnpaid(inv) || inv.isOverdue || !inv.dueDate || inv.totalCents == null || inv.totalCents <= 0) continue;
      if (today && daysBetween(today, inv.dueDate) < 0) continue;
      cands.push(entryOf(card, inv));
    }
  }
  if (cands.length === 0) return { status: "none", text: NO_NEXT };
  const min = cands.map((c) => c.invoice.dueDate).sort()[0];
  const same = cands.filter((c) => c.invoice.dueDate === min);
  const first = same[0];
  const cents = first.invoice.totalCents;
  return {
    status: "ok",
    date: ddmm(min),
    dueDate: min,
    cardId: first.cardId,
    cardName: first.cardName,
    amount: { amount: (cents / 100).toFixed(2), currency: first.currency },
    amountCents: cents,
    others: same.length - 1,
  };
}

/** N14: o texto de `nextDueParts`. Empate e "só vencidas" têm texto próprio (T142). */
export function nextDue(cards, today) {
  const p = nextDueParts(cards, today);
  if (p.status !== "ok") return p;
  const base = `${p.date} · ${p.cardName} ${fmtCents(p.amountCents, p.amount.currency)}`;
  return { status: "ok", text: p.others > 0 ? `${base} · +${plural(p.others, "cartão", "cartões")} no mesmo dia` : base };
}

/**
 * N15: "Comprometido em parcelas" (tela inicial). Por cartão ativo, `futureInstallments` = { amount, last_invoice } (BE-9);
 * soma por moeda (nunca entre moedas) e "até {mmm/aa}" = a última fatura entre todos. Sem parcelas → null (T143).
 */
export function committedInstallments(entries, { base = null } = {}) {
  const items = [];
  let until = null;
  let anyPositive = false;
  for (const { card, futureInstallments: fi } of entries ?? []) {
    if (!isActive(card) || !fi) continue;
    const cents = toCents(fi.amount);
    if (cents === 0) continue;
    items.push({ amount: cents == null ? null : cents / 100, currency: card.currency ?? null, raw: fi.amount, owner: card.id });
    if (cents != null && fi.last_invoice && (!until || compareInvoice(fi.last_invoice, until) > 0)) until = { year: fi.last_invoice.year, month: fi.last_invoice.month };
    if (cents != null) anyPositive = true;
  }
  if (items.length === 0 || (!anyPositive && !items.some((i) => i.amount == null))) return null;
  const totals = totalsByCurrency(items.map((i) => ({ amount: i.raw && typeof i.raw === "object" ? i.raw : i.amount, currency: i.currency, owner: i.owner })), { base });
  const totalText = formatTotals(totals);
  return { totals, totalText, until, text: until ? `${totalText} até ${shortMonthYear(until)}` : totalText };
}

export { ABSENT };
