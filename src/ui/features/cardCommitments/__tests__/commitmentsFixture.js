import { ok, fail, money } from "../../cards/model/hooks/__tests__/httpDouble.js";
import { ORG, PUB, TODAY_DATE, cardWire, histRow, invoiceWire } from "../../cardDetail/__tests__/cardDetailFixture.js";

export { ORG, PUB, TODAY_DATE, cardWire, ok, fail, money };

/** The sample mass of the SPEC (section 0, "Massa por fatura"): Principal, today 27/11/2026. */
const NOTEBOOK = { series_id: "s-notebook", transaction_id: 17, description: "Notebook Dell", total: 10, first: 3, amount: 489.9, category_id: "cat-comp", category_name: "Compras pessoais", category_color: "#7C3AED", purchase_date: "2026-09-17" };
const FRIDGE = { series_id: "s-fridge", transaction_id: 18, description: "Geladeira Brastemp Frost Free Inverse 462 litros", total: 12, first: 4, amount: 274.17, last: 274.13, category_id: "cat-house", category_name: "Moradia", category_color: "#6B7280", purchase_date: "2026-08-22" };

const addMonth = ({ year, month }, n) => { const i = year * 12 + month - 1 + n; return { year: Math.floor(i / 12), month: (i % 12) + 1 }; };
const OPEN = { year: 2026, month: 11 };

function installmentsOf(serie, at) {
  const n = serie.first + at;
  if (n > serie.total) return null;
  const value = n === serie.total && serie.last ? serie.last : serie.amount;
  const due = addMonth(OPEN, at + 1);
  return {
    transaction_id: serie.transaction_id + at * 100, series_id: serie.series_id, description: serie.description, amount: money(value), installment_number: n, total_installments: serie.total,
    due_date: `${due.year}-${String(due.month).padStart(2, "0")}-07`, purchase_date: serie.purchase_date, category_id: serie.category_id, category_name: serie.category_name, category_color: serie.category_color,
    original_total: money(serie.amount * serie.total), paid_installment_numbers: Array.from({ length: serie.first - 1 }, (_, i) => i + 1), linked_refunds_count: 0, linked_refunds_total: money(0),
  };
}

const cents = (v) => Math.round(Number(v) * 100);
const fmt = (c) => (c / 100).toFixed(2);

/** `by_invoice` from nov/26 (open) for `count` invoices; `subscriptions` = what the card expects each month. */
export function byInvoiceWire({ count = 13, series = [NOTEBOOK, FRIDGE], monthly = 238.1, annualIn = { "2026-12": 199, "2027-12": 199 } } = {}) {
  return Array.from({ length: count }, (_, at) => {
    const invoice = addMonth(OPEN, at);
    const items = series.map((s) => installmentsOf(s, at)).filter(Boolean);
    const inst = items.reduce((sum, i) => sum + cents(i.amount.amount), 0);
    const key = `${invoice.year}-${String(invoice.month).padStart(2, "0")}`;
    const open = at === 0;
    const recPosted = open ? cents(monthly) : 0;
    const expM = open ? 0 : cents(monthly);
    const expA = cents(annualIn[key] ?? 0);
    const posted = inst + recPosted;
    return {
      invoice, status: open ? "open" : "forecast", installments_amount: money(fmt(inst)), recurring_posted_amount: money(fmt(recPosted)), posted_amount: money(fmt(posted)),
      expected_monthly_amount: money(fmt(expM)), expected_annual_amount: money(fmt(expA)), expected_recurring_amount: money(fmt(expM + expA)), projected_total: money(fmt(posted + expM + expA)), installments: items,
    };
  });
}

export const remainingWire = (o = {}) => ({
  complete: true, gross_amount: money(6386.69), linked_refunds_amount: money(0), net_amount: money(6386.69),
  series: [
    { series_id: NOTEBOOK.series_id, description: NOTEBOOK.description, category_name: NOTEBOOK.category_name, remaining_installments: 8, remaining_amount: money(3919.2), linked_refunds_amount: money(0), last_due_date: "2027-07-07", next_amount: money(489.9) },
    { series_id: FRIDGE.series_id, description: FRIDGE.description, category_name: FRIDGE.category_name, remaining_installments: 9, remaining_amount: money(2467.49), linked_refunds_amount: money(0), last_due_date: "2027-08-07", next_amount: money(274.17) },
  ], ...o,
});

export const futureWire = (o = {}) => ({ monthly_breakdown: [], by_invoice: byInvoiceWire(), remaining_balance: remainingWire(), ending_soon: [], ...o });

const R = (amount, extra = {}) => ({ amount: Number(amount).toFixed(2), currency: "BRL", ...extra });
const catWork = { id: "cat-work", name: "Trabalho", color: "#2563EB" };
const catFun = { id: "cat-fun", name: "Lazer", color: "#DB2777" };

const subItem = (key, name, cat, cadence, amount, yearly, extra = {}) => ({
  key, series_id: null, name, category: cat, cadence, current_amount: R(amount), previous_amount: null, changed_in_invoice: null, yearly_amount: R(yearly),
  next_charge: { date: cadence === "annual" ? "2026-12-12" : "2026-12-05", invoice: { year: 2026, month: 12 } }, is_low_usage: false, first_charge_date: "2026-09-12",
  history: [11, 10, 9].map((m, i) => ({ invoice: { year: 2026, month: m }, date: `2026-${String(m).padStart(2, "0")}-12`, amount: R(amount), transaction_id: 1000 + key.length * 10 + i })), ...extra,
});
export const ITEMS = {
  chatgpt: subItem("chatgpt", "ChatGPT", catWork, "monthly", 99.5, 1194),
  netflix: subItem("netflix", "Netflix", catFun, "monthly", 59.9, 718.8, { previous_amount: R(44.9), changed_in_invoice: { year: 2026, month: 11 }, first_charge_date: "2026-01-12",
    history: [[11, 59.9], [10, 44.9], [9, 44.9]].map(([m, v], i) => ({ invoice: { year: 2026, month: m }, date: `2026-${m}-12`, amount: R(v), transaction_id: 2000 + i })) }),
  academia: subItem("academia", "Academia", catFun, "monthly", 43.8, 525.6, { is_low_usage: true }),
  spotify: subItem("spotify", "Spotify", catFun, "monthly", 34.9, 418.8),
  duolingo: subItem("duolingo", "Duolingo", catWork, "annual", 199, 199, { first_charge_date: "2024-12-12" }),
};
const alert = (type, key, extra = {}) => ({ id: `${type}:${key}:x`, type, item_key: key, name: ITEMS[key]?.name ?? key, amount: ITEMS[key]?.current_amount ?? R(29.9), previous_amount: null, yearly_impact: null, due_in_days: null, invoices: [], item: ITEMS[key] ?? null, ...extra });
/** Out of order on purpose: the screen sorts them (N55). */
export const ALERTS = [
  alert("stopped", "hulu", { name: "Hulu", amount: R(29.9), invoices: [{ year: 2026, month: 9 }, { year: 2026, month: 10 }], item: { ...subItem("hulu", "Hulu", catFun, "monthly", 29.9, 358.8), history: [{ invoice: { year: 2026, month: 8 }, date: "2026-08-10", amount: R(29.9), transaction_id: 7 }] } }),
  alert("low_usage", "academia", { yearly_impact: R(525.6) }),
  alert("renews_soon", "duolingo", { due_in_days: 15 }),
  alert("new", "spotify"),
  alert("price_increase", "netflix", { previous_amount: R(44.9), yearly_impact: R(180) }),
];
export const recurringWire = (o = {}) => ({
  card_id: 1, monthly_total: R(238.1), yearly_total: R(3056.2), low_usage_yearly: R(525.6), items: Object.values(ITEMS), alerts: ALERTS, other_accounts_count: 2, ...o,
});

/** `history` rows (include_commitments): jun..nov/26. */
const HIST_INST = { 6: [], 7: [], 8: [[FRIDGE, 274.17]], 9: [[FRIDGE, 274.17], [NOTEBOOK, 489.9]], 10: [[FRIDGE, 274.17], [NOTEBOOK, 489.9]], 11: [[FRIDGE, 274.17], [NOTEBOOK, 489.9]] };
export function historyRow(month, o = {}) {
  const parts = HIST_INST[month] ?? [];
  const inst = parts.reduce((s, [, v]) => s + cents(v), 0);
  const breakdown = [
    ...parts.map(([s, v]) => ({ category_id: s.category_id, category_name: s.category_name, category_color: s.category_color, installments_amount: R(v), recurring_charges_amount: R(0) })),
    { category_id: catWork.id, category_name: catWork.name, category_color: catWork.color, installments_amount: R(0), recurring_charges_amount: R(112.4) },
    { category_id: catFun.id, category_name: catFun.name, category_color: catFun.color, installments_amount: R(0), recurring_charges_amount: R(110.7) },
  ];
  const rec = month === 11 ? 238.1 : 223.1;
  return {
    ...histRow(month, 1000 + month, month === 11 ? "open" : "paid", { due_date: `2026-${String(month + 1).padStart(2, "0")}-07` }), year: 2026, installments_amount: R(fmt(inst)),
    recurring_charges_amount: R(rec), commitments_category_breakdown: month === 11 ? [
      ...parts.map(([s, v]) => ({ category_id: s.category_id, category_name: s.category_name, category_color: s.category_color, installments_amount: R(v), recurring_charges_amount: R(0) })),
      { category_id: catWork.id, category_name: catWork.name, category_color: catWork.color, installments_amount: R(0), recurring_charges_amount: R(127.4) },
      { category_id: catFun.id, category_name: catFun.name, category_color: catFun.color, installments_amount: R(0), recurring_charges_amount: R(110.7) },
    ] : breakdown, ...o,
  };
}
/** The answer to `invoices/history?months=N`: the last N invoices up to nov/26. */
export function historyWire(months = 6, { rows } = {}) {
  const all = rows ?? [6, 7, 8, 9, 10, 11].map((m) => historyRow(m));
  return { card_id: 1, card_name: "Principal", period_start: "2026-06-01", period_end: "2026-11-30", summary: { total_spent: 0, average_monthly: 0, highest_month: null, lowest_month: null }, monthly_data: all.slice(-months) };
}

/** HTTP routes for the screen; `over` replaces the answer of a route by key. */
export function routesFor({ cards = [cardWire()], future = futureWire(), recurring = recurringWire(), history = null, extra = [] } = {}) {
  return [
    ...extra,
    { method: "GET", match: /^\/credit-cards$/, reply: () => ok(cards) },
    { method: "GET", match: /\/invoices\/history$/, reply: (c) => (typeof history === "function" ? history(c) : ok(history ?? historyWire(Number(c.params.months)))) },
    { method: "GET", match: /\/future-commitments$/, reply: (c) => (typeof future === "function" ? future(c) : ok(future)) },
    { method: "GET", match: /\/recurring-charges$/, reply: (c) => (typeof recurring === "function" ? recurring(c) : ok(recurring)) },
    { method: "GET", match: /\/invoices\/(\d+)\/(\d+)$/, reply: () => ok(invoiceWire()) },
    { method: "GET", match: /^\/tags\/catalog$/, reply: () => ok({ categories: [] }) },
    { method: "GET", match: /^\/accounts$/, reply: () => ok([]) },
  ];
}
export { NOTEBOOK, FRIDGE, cents, fmt };

/** `n` monthly rows ending nov/26 (older months first), every one with an invoice. */
export function historyRowsBack(n) {
  return Array.from({ length: n }, (_, i) => {
    const idx = 2026 * 12 + 10 - (n - 1 - i);
    const year = Math.floor(idx / 12);
    const month = (idx % 12) + 1;
    return historyRow(month, { year, month, invoice_id: 5000 + i, status: i === n - 1 ? "open" : "paid" });
  });
}
