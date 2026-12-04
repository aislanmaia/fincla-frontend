import { ok, fail, money } from "../../cards/model/hooks/__tests__/httpDouble.js";

/** A massa do gabarito (SPEC §7): Principal ••4821, fatura de novembro aberta a 3 dias do fechamento. */
export const PUB = "11111111-1111-4111-8111-111111111111";
export const ORG = "org-1";
export const TODAY_DATE = new Date(2026, 10, 27, 12, 0, 0); // 27/11/2026, data LOCAL

export const cardWire = (o = {}) => ({
  id: 1, public_id: PUB, description: "Principal", last4: "4821", brand: "mastercard", currency: "BRL", color: "#7C3AED", closing_day: 30, due_day: 7,
  credit_limit: money(8000), used_limit: money(7260.87), account_id: "acc-1", archived_at: null, notes: null, cycle_rules: [], ...o,
});

const tag = (name, color) => ({ category: [{ id: `t-${name}`, name, color, system_key: null }] });
const item = (id, date, description, amount, cat, color, extra = {}) => ({
  id, series_id: null, transaction_id: id, transaction_date: date, description, amount: money(amount), installment_number: 1, total_installments: 1, modality: "cash",
  tags: tag(cat, color), purchase_info: { purchase_date: date, total_value: money(amount), last_installment_date: date }, ...extra,
});
export const ITEMS = [
  item(901, "2026-11-27", "iFood", 71.82, "Alimentação", "#059669"),
  item(902, "2026-11-19", "Drogasil", 50.97, "Saúde", "#DC2626"),
  item(903, "2026-11-17", "Drogasil", 82.97, "Saúde", "#DC2626"),
  item(904, "2026-11-10", "Mercado", 300, "Alimentação", "#059669"),
  item(905, "2026-11-09", "Posto", 231.09, "Transporte", "#2563EB"),
  item(906, "2026-11-05", "Padaria", 137.36, "Alimentação", "#059669"),
  item(907, "2026-11-03", "Cinema", 100, "Lazer", "#7C3AED"),
  item(908, "2026-10-20", "Notebook", 489.9, "Compras pessoais", "#7C3AED", { series_id: "s1", installment_number: 3, total_installments: 10, modality: "installment" }),
  item(909, "2026-09-20", "Geladeira", 274.17, "Moradia", "#6B7280", { series_id: "s2", installment_number: 4, total_installments: 12, modality: "installment" }),
];

const pt = (day, date, c) => ({ day, date, cumulative: money(c) });
export const invoiceWire = (o = {}) => ({
  invoice_id: 111, month: "2026-11", due_date: "2026-12-07", closing_date: "2026-11-30", status: "open", is_overdue: false, paid_date: null, days_until_due: 10,
  total_amount: money(1638.25), previous_month_total: money(1164.3), month_over_month_change: 40.7, limit_usage_percent: 5,
  six_month_average: money(1325.85), six_month_average_change: 23.6, six_month_average_invoices_count: 6, items_count: 9, items: ITEMS,
  category_breakdown: [
    { category_id: "cat-food", category_name: "Alimentação", category_color: "#059669", total: money(509.15), percentage: 31.07, transaction_count: 3 },
    { category_id: "cat-comp", category_name: "Compras pessoais", category_color: "#7C3AED", total: money(489.9), percentage: 29.9, transaction_count: 1 },
    { category_id: "cat-trans", category_name: "Transporte", category_color: "#2563EB", total: money(231.09), percentage: 14.1, transaction_count: 1 },
  ],
  spending_pace: {
    cycle_start: "2026-10-31", cycle_end: "2026-11-30",
    // Open invoice as the API sends it (the previous cycle is complete: its installments sit on its LAST point, 764,07 on 30/10): the series stops today and leaves the installments (764,07, dated at the payment day) out.
    current: [pt(1, "2026-10-31", 0), pt(10, "2026-11-09", 231.09), pt(20, "2026-11-19", 802.36), pt(28, "2026-11-27", 874.18)],
    previous: { cycle_start: "2026-10-01", cycle_end: "2026-10-30", points: [pt(1, "2026-10-01", 0), pt(10, "2026-10-10", 150), pt(28, "2026-10-28", 400.23), pt(30, "2026-10-30", 1164.3)] },
  },
  commitments_summary: { recurring_count: 0, recurring_total: money(0), installments_count: 2, installments_total: money(764.07), ending_count: 0, ending_released: money(0), refunds_count: 0, refunds_total: money(0) },
  changes: {
    previous_available: true, previous_month: "2026-10",
    categories: [
      { category_id: "cat-food", category_name: "Alimentação", category_color: "#059669", current_total: money(509.15), previous_total: money(79.15), change: money(430) },
      { category_id: "cat-trans", category_name: "Transporte", category_color: "#2563EB", current_total: money(231.09), previous_total: money(0), change: money(231.09) },
      { category_id: "cat-lazer", category_name: "Lazer", category_color: "#7C3AED", current_total: money(0), previous_total: money(100), change: money(-100) },
    ],
    items: [], one_off: { current_count: 7, current_total: money(874.18), previous_count: 8, previous_total: money(400.23) },
  },
  last_reconciliation: null, reconciled: false, paid_account_id: null,
  ...o,
});

const hist = (month, total, status, extra = {}) => ({
  year: 2026, month, month_name: "x", total_amount: money(total), status, invoice_id: 100 + month, items_count: 5, top_category: "Alimentação",
  due_date: `2026-${String(month + 1).padStart(2, "0")}-07`, is_overdue: false, paid_date: status === "paid" ? `2026-${String(month + 1).padStart(2, "0")}-07` : null,
  category_breakdown: { "Alimentação": money(month === 11 ? 509.15 : 400), "Compras pessoais": money(month === 11 ? 489.9 : 0) }, ...extra,
});
export const historyWire = (rows) => ({
  card_id: 1, card_name: "Principal", period_start: "2026-06-01", period_end: "2026-11-30", summary: { total_spent: 0, average_monthly: 0, highest_month: null, lowest_month: null },
  monthly_data: rows ?? [hist(6, 1210, "paid"), hist(7, 1398, "paid"), hist(8, 1502, "paid"), hist(9, 1300, "paid"), hist(10, 1164.3, "paid"), hist(11, 1638.25, "open", { due_date: "2026-12-07" })],
});
export const histRow = hist;

export const entry = (y, m, status, extra = {}) => ({ invoice: { year: y, month: m }, status, installments_amount: money(764.07), recurring_posted_amount: money(0), posted_amount: money(764.07), expected_monthly_amount: money(0), expected_annual_amount: money(0), expected_recurring_amount: money(0), projected_total: money(1201.17), ...extra });
export const futureWire = (o = {}) => ({
  monthly_breakdown: [], by_invoice: [entry(2026, 11, "open"), entry(2026, 12, "forecast"), entry(2027, 1, "forecast", { projected_total: money(980) }), entry(2027, 7, "forecast", { installments_amount: money(489.9) })],
  remaining_balance: { complete: true, gross_amount: money(0), linked_refunds_amount: money(0), net_amount: money(0), series: [{ series_id: "s1", remaining_amount: money(6386.69) }] },
  ending_soon: [], ...o,
});

/** Rotas do dublê HTTP para a tela. `over` troca/acrescenta rotas pelo `match` textual. */
export function routesFor({ cards = [cardWire()], invoice = invoiceWire(), history = historyWire(), current = invoice, future = futureWire(), week, budgets = { budgets: [] }, note = { note: null }, extra = [] } = {}) {
  return [
    ...extra,
    { method: "GET", match: /^\/credit-cards$/, reply: () => ok(cards) },
    { method: "GET", match: /\/invoices\/history$/, reply: () => ok(history) },
    { method: "GET", match: /\/invoices\/current$/, reply: () => ok(current) },
    { method: "GET", match: /\/future-commitments$/, reply: () => ok(future) },
    { method: "GET", match: /\/invoices\/\d+\/\d+\/note$/, reply: () => ok(note) },
    { method: "GET", match: /\/invoices\/(\d+)\/(\d+)$/, reply: () => ok(invoice) },
    { method: "GET", match: /^\/transactions\/summary$/, reply: () => ok(week ?? { total_income: money(0), total_expenses: money(874.18), balance: money(-874.18), breakdown: { by_category: [], by_month: [], by_invoice: [], by_week: [{ week_start: "2026-10-26", amount: money(27.74) }, { week_start: "2026-11-02", amount: money(640.68) }, { week_start: "2026-11-16", amount: money(133.94) }, { week_start: "2026-11-23", amount: money(71.82) }] } }) },
    { method: "GET", match: /^\/budgets$/, reply: () => ok(budgets) },
  ];
}
export { ok, fail, money };
