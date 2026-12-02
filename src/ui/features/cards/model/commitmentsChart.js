import { toCents, fmtCents, monthShort, shortMonthYear, compareInvoice } from "./format.js";

const MAX_MONTHS = 24;
const monthsBetween = (a, b) => (b.year - a.year) * 12 + (b.month - a.month);

/**
 * N61: período das faturas pagas. 3/6/12 = `history?months=n`; "Desde o início" = no máximo as últimas 24 (com mais, o chip diz
 * "Últimas 24 faturas"); De/Até não passa da 1ª fatura nem de 24.
 */
export function paidPeriod({ choice, invoicesSinceFirst = null, firstInvoice = null, current = null }) {
  if (choice === "none") return { months: 0, label: "Nenhuma" };
  if (choice === "all") {
    const n = invoicesSinceFirst ?? MAX_MONTHS;
    return n > MAX_MONTHS ? { months: MAX_MONTHS, label: "Últimas 24 faturas" } : { months: n, label: "Desde o início" };
  }
  if (typeof choice === "number") return { months: choice, label: `Últimas ${choice} faturas` };
  const from = firstInvoice && compareInvoice(choice.from, firstInvoice) < 0 ? firstInvoice : choice.from;
  const months = Math.min(MAX_MONTHS, monthsBetween(from, choice.to) + 1);
  return { months, from, to: choice.to, label: `${shortMonthYear(from)} a ${shortMonthYear(choice.to)}`, current };
}

/** N61: período das faturas que vêm (máximo 24; "Até a última parcela" corta em 24). */
export function futurePeriod({ choice, open = null, lastInvoice = null }) {
  if (choice === "last") {
    if (!open || !lastInvoice) return { months: null, capped: false };
    // `months` = quantas faturas depois da aberta (a aberta já vem em `by_invoice`).
    const n = Math.max(1, monthsBetween(open, lastInvoice));
    return { months: Math.min(MAX_MONTHS, n), capped: n > MAX_MONTHS };
  }
  return { months: Math.min(MAX_MONTHS, choice), capped: choice > MAX_MONTHS };
}

/**
 * N62: uma barra por fatura (mês do fechamento) = parcelas + assinaturas. Antes da aberta vem do `history`
 * (`recurring_charges_amount`); da aberta em diante, de `by_invoice` (que vence se as duas têm o mês). Mês sem fatura não tem barra.
 * Fase: paga → "paid"; aberta → "current" com "· atual"; fechada/vencida não paga → "current"; depois da aberta → "future".
 */
export function commitmentBars({ history, byInvoice, currency }) {
  const future = byInvoice ?? [];
  const firstFuture = future.length ? future[0].invoice : null;
  const bars = [];
  for (const h of history ?? []) {
    if (h.invoice_id === null || (firstFuture && compareInvoice(h, firstFuture) >= 0)) continue;
    const phase = h.status === "paid" ? "paid" : "current";
    bars.push(barOf({ year: h.year, month: h.month, label: monthShort(h.month), phase, inst: toCents(h.installments_amount), rec: toCents(h.recurring_charges_amount) }));
  }
  for (const e of future) {
    const phase = e.status === "forecast" ? "future" : "current";
    const posted = toCents(e.recurring_posted_amount);
    const expected = toCents(e.expected_recurring_amount);
    const rec = posted == null || expected == null ? null : posted + expected;
    const label = e.status === "open" ? `${monthShort(e.invoice.month)} · atual` : monthShort(e.invoice.month);
    bars.push(barOf({ year: e.invoice.year, month: e.invoice.month, label, phase, inst: toCents(e.installments_amount), rec }));
  }
  const max = Math.max(0, ...bars.map((b) => b.cents ?? 0));
  return {
    historyMissing: history == null,
    bars: bars.map((b) => ({ ...b, heightPct: b.cents != null && max > 0 ? (b.cents / max) * 100 : 0, valueText: fmtCents(b.cents, currency) })),
  };
}
function barOf({ year, month, label, phase, inst, rec }) {
  return {
    year, month, label, phase, installmentsCents: inst, recurringCents: rec,
    cents: inst == null ? null : inst + (rec ?? 0), partial: inst != null && rec == null,
  };
}

/**
 * N63: média por categoria = Σ (parcelas + assinaturas da categoria) ÷ F, F = faturas devolvidas na janela
 * (fatura sem a categoria conta em F). Parte desconhecida deixa a média desconhecida (nunca 0).
 */
export function categoryAverage({ history, currency }) {
  const invoices = (history ?? []).filter((h) => h.invoice_id !== null);
  if (invoices.length === 0) return null;
  const sums = new Map();
  for (const h of invoices) {
    for (const c of h.commitments_category_breakdown ?? []) {
      const key = c.category_id ?? "none";
      const name = c.category_name || "Sem categoria";
      const inst = toCents(c.installments_amount);
      const rec = toCents(c.recurring_charges_amount);
      const cur = sums.get(key) ?? { name, cents: 0 };
      cur.cents = cur.cents == null || inst == null || rec == null ? null : cur.cents + inst + rec;
      sums.set(key, cur);
    }
  }
  const rows = [...sums].map(([id, v]) => ({ id, name: v.name, averageCents: v.cents == null ? null : Math.round(v.cents / invoices.length) }));
  rows.sort((a, b) => (a.averageCents == null) - (b.averageCents == null) || (b.averageCents ?? 0) - (a.averageCents ?? 0) || a.name.localeCompare(b.name, "pt"));
  const first = invoices[0];
  const last = invoices[invoices.length - 1];
  return {
    count: invoices.length, rows, currency,
    title: `Média por categoria · ${shortMonthYear(first)} a ${shortMonthYear(last)}`,
  };
}
