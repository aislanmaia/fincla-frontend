import { ok, money } from "../../cards/model/hooks/__tests__/httpDouble.js";
import { ORG, PUB, TODAY_DATE, cardWire, futureWire, historyWire, invoiceWire } from "../../cardDetail/__tests__/cardDetailFixture.js";

export { ORG, PUB, TODAY_DATE, cardWire, ok, money };

/** O gabarito do Extrato de novembro (SPEC §0/§7): 8 compras avulsas = R$ 874,18, 2 parcelas = R$ 764,07, total R$ 1.638,25. */
export const CATS = {
  food: { id: "cat-food", label: "Alimentação", color: "#059669" },
  health: { id: "cat-health", label: "Saúde", color: "#DC2626" },
  trans: { id: "cat-trans", label: "Transporte", color: "#2563EB" },
  fun: { id: "cat-fun", label: "Lazer", color: "#7C3AED" },
  shop: { id: "cat-shop", label: "Compras pessoais", color: "#7C3AED" },
  home: { id: "cat-home", label: "Moradia", color: "#6B7280" },
};
const NOV = { id: 111, year: 2026, month: 11 };
const OCT = { id: 110, year: 2026, month: 10 };
const SEP = { id: 109, year: 2026, month: 9 };

const tx = (id, date, description, value, cat, invoice, extra = {}) => ({
  id, type: "expense", description, value: money(value), date: `${date}T12:00:00`, status: "confirmed", recurring: false, series_id: null, credit_card_id: 1,
  tags: { categoria: [{ id: cat.id, name: cat.label, label: cat.label, color: cat.color, system_key: null }] }, installment_info: null, refunds_summary: null, invoice, ...extra,
});
const part = (n, total, amount, due) => [{ installment_number: n, total_installments: total, amount, due_date: due, purchase_date: null }];

export const ROWS = [
  tx(901, "2026-11-27", "iFood", 71.82, CATS.food, NOV),
  tx(902, "2026-11-19", "Drogasil", 50.97, CATS.health, NOV),
  tx(903, "2026-11-17", "Drogasil", 82.97, CATS.health, NOV),
  tx(904, "2026-11-12", "Feira", 69.97, CATS.food, NOV),
  tx(905, "2026-11-09", "Posto", 131.09, CATS.trans, NOV),
  tx(906, "2026-11-06", "Mercado", 230, CATS.food, NOV),
  tx(907, "2026-11-05", "Padaria", 137.36, CATS.food, NOV),
  tx(908, "2026-11-03", "Cinema", 100, CATS.fun, NOV),
  tx(909, "2026-10-20", "Notebook", 489.9, CATS.shop, NOV, { series_id: "s1", installment_info: part(3, 10, 489.9, "2026-12-07") }),
  tx(910, "2026-09-20", "Geladeira", 274.17, CATS.home, NOV, { series_id: "s2", installment_info: part(4, 12, 274.17, "2026-12-07") }),
  tx(911, "2026-10-15", "Drogasil", 61.2, CATS.health, OCT),
  tx(912, "2026-09-12", "Drogasil", 44.1, CATS.health, SEP),
];

const value = (row) => Number(row.value.amount);
const day = (date) => date.slice(0, 10);
const monday = (date) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};
const isParcel = (row) => row.installment_info != null;

/** Aplica os filtros do pedido como o servidor (invoice_id, description, category, datas, commitment_kind, type). */
export function filterRows(params, rows = ROWS) {
  const ids = [params.invoice_id].flat().filter((v) => v != null).map(Number);
  return rows.filter((row) => (
    (ids.length === 0 || ids.includes(row.invoice.id)) &&
    (!params.description || row.description.toLowerCase().includes(String(params.description).toLowerCase())) &&
    (!params.category || [params.category].flat().includes(row.tags.categoria[0].id)) &&
    (!params.date_start || day(row.date) >= params.date_start) && (!params.date_end || day(row.date) <= params.date_end) &&
    (params.commitment_kind !== "one_off" || !isParcel(row)) && (params.commitment_kind !== "installment" || isParcel(row)) &&
    (!params.type || row.type === params.type)
  ));
}

export function summaryOf(params, rows = ROWS) {
  const found = filterRows(params, rows);
  const total = found.reduce((sum, row) => sum + value(row), 0);
  const byCategory = new Map();
  for (const row of found) byCategory.set(row.tags.categoria[0].label, (byCategory.get(row.tags.categoria[0].label) ?? 0) + value(row));
  const byWeek = new Map();
  for (const row of found) byWeek.set(monday(day(row.date)), (byWeek.get(monday(day(row.date))) ?? 0) + value(row));
  return {
    total_transactions: found.length, by_currency: found.length ? [money(total)] : [], total_expenses: money(total), total_income: money(0), balance: money(-total),
    breakdown: params.include_breakdown ? {
      by_category: [...byCategory].map(([category, amount]) => ({ category, amount: money(amount) })),
      by_month: [], by_invoice: [], by_week: [...byWeek].sort().map(([week_start, amount]) => ({ week_start, amount: money(amount) })),
    } : null,
  };
}

export const SORTS = { date: (a, b) => b.date.localeCompare(a.date) };

/**
 * Rotas do Extrato sobre o dublê HTTP (`installHttp`): cartão, histórico, catálogo de categorias, lista e resumo calculados das
 * linhas pelos MESMOS parâmetros que a tela manda. `list`/`summary` deixam o teste trocar a resposta (erro, atraso).
 */
export function ledgerRoutes({ rows = ROWS, list, summary, extra = [], invoice = invoiceWire(), trashOf = (id) => ({ trash_id: `trash-${id}`, transaction_ids: [id] }) } = {}) {
  return [
    ...extra,
    // Lixeira (BE-13) no nível HTTP: o hook real de excluir/restaurar roda sobre estas rotas.
    { method: "DELETE", match: /^\/transactions\/\d+$/, reply: (call) => ok(trashOf(Number(call.path.split("/").pop()))) },
    { method: "POST", match: /^\/transactions\/trash\/[^/]+\/restore$/, reply: (call) => ok({ trash_id: call.path.split("/")[3], transaction_ids: [] }) },
    { method: "GET", match: /^\/credit-cards$/, reply: () => ok([cardWire()]) },
    { method: "GET", match: /\/invoices\/history$/, reply: () => ok(historyWire()) },
    { method: "GET", match: /\/invoices\/current$/, reply: () => ok(invoice) }, // a aberta de hoje (a mesma de novembro, já no histórico)
    { method: "GET", match: /\/future-commitments$/, reply: () => ok(futureWire()) },
    { method: "GET", match: /\/invoices\/(\d+)\/(\d+)$/, reply: () => ok(invoice) },
    { method: "GET", match: /^\/tags\/catalog$/, reply: () => ok({ categories: Object.values(CATS).map((c) => ({ id: c.id, system_key: null, label: c.label, icon_key: null, color: c.color, allowed_transaction_types: ["expense"], is_fallback: false, details: [] })) }) },
    { method: "GET", match: /^\/transactions$/, reply: (call) => {
      if (list) return list(call, rows);
      const found = filterRows(call.params, rows).sort((a, b) => b.date.localeCompare(a.date));
      const limit = Number(call.params.limit ?? 30);
      const page = Number(call.params.page ?? 1);
      return ok({ data: found.slice((page - 1) * limit, page * limit), pagination: { total: found.length, page, limit, pages: Math.max(1, Math.ceil(found.length / limit)) } });
    } },
    { method: "GET", match: /^\/transactions\/summary$/, reply: (call) => (summary ? summary(call, rows) : ok(summaryOf(call.params, rows))) },
  ];
}
