import { card, invoiceWire, money, ok } from "../../cards/model/hooks/__tests__/httpDouble.js";
import futuros from "../../../../api/__fixtures__/card_future_commitments.example.json";

/** Massa de exemplo da SPEC §0 (hoje = 27/11/2026): Principal, Loja e Travel. */
export const TODAY = new Date(2026, 10, 27, 10, 0, 0);

export const principal = card({
  id: 1, public_id: "p1", brand: "Mastercard", description: "Principal", last4: "4821", color: "#7C3AED", closing_day: 30, due_day: 7,
  credit_limit: money(8000), used_limit: money(7260.87), future_installments: { amount: money(5622.62), last_invoice: { year: 2027, month: 7 } },
});
export const loja = card({
  id: 2, public_id: "p2", brand: "Elo", description: "Loja", last4: "7710", color: "#D97706", closing_day: 10, due_day: 17,
  credit_limit: money(1000), used_limit: money(845.17), future_installments: { amount: money(233.3), last_invoice: { year: 2026, month: 12 } },
});
export const travel = card({
  id: 3, public_id: "p3", brand: "Visa", description: "Travel", last4: "1093", color: "#0EA5E9", closing_day: 25, due_day: 2,
  credit_limit: null, used_limit: null, future_installments: null,
});

export const overdueBody = {
  count: 1, total_amount: money(315.76), by_currency: [], oldest_due_date: "2026-11-17",
  items: [{ credit_card_id: 2, card_name: "Loja", invoice_id: 9, month: "2026-11", due_date: "2026-11-17", amount: money(315.76), days_overdue: 10 }],
};

/** Rotas do dublê HTTP para a massa; `o` troca qualquer resposta por nome. */
export function massRoutes(o = {}) {
  return [
    { match: /\/credit-cards$/, reply: () => o.cards ?? ok([principal, loja, travel]) },
    { match: /\/credit-cards\/overdue-invoices$/, reply: () => o.overdue ?? ok(overdueBody) },
    { match: /\/credit-cards\/1\/invoices\/current$/, reply: () => o.cur1 ?? ok(invoiceWire({ month: "2026-11", total_amount: money(1638.25) })) },
    { match: /\/credit-cards\/2\/invoices\/current$/, reply: () => o.cur2 ?? ok(invoiceWire({ month: "2026-12", closing_date: "2026-12-10", due_date: "2026-12-17", total_amount: money(529.41) })) },
    { match: /\/credit-cards\/3\/invoices\/current$/, reply: () => o.cur3 ?? ok(invoiceWire({ month: "2026-11", status: "closed", closing_date: "2026-11-25", due_date: "2026-12-02", total_amount: money(1165.18) })) },
    { match: /\/credit-cards\/1\/invoices\/2026\/11$/, reply: (c) => o.inv1 ? o.inv1(c) : ok(invoiceWire({ month: "2026-11", total_amount: money(1638.25) })) },
    { match: /\/credit-cards\/1\/invoices\/2026\/10$/, reply: () => ok(invoiceWire({ month: "2026-10", status: "paid", total_amount: money(1164.3) })) },
    { match: /\/credit-cards\/2\/invoices\/2026\/11$/, reply: (c) => o.inv2nov ? o.inv2nov(c) : ok(invoiceWire({ month: "2026-11", status: "closed", is_overdue: true, due_date: "2026-11-17", total_amount: money(315.76) })) },
    { match: /\/credit-cards\/2\/invoices\/2026\/12$/, reply: () => o.inv2 ?? ok(invoiceWire({ month: "2026-12", total_amount: money(529.41) })) },
    { match: /\/credit-cards\/3\/invoices\/2026\/11$/, reply: () => o.inv3 ?? ok(invoiceWire({ month: "2026-11", status: "closed", due_date: "2026-12-02", total_amount: money(1165.18) })) },
    { match: /\/credit-cards\/3\/invoices\/2026\/10$/, reply: () => ok(invoiceWire({ month: "2026-10", status: "paid", total_amount: money(900) })) },
    { match: /\/credit-cards\/\d+\/future-commitments$/, reply: () => o.future ?? ok(structuredClone(futuros)) },
    { match: /\/transactions$/, reply: () => o.tx ?? ok({ data: [], pagination: { total: 0 } }) },
  ];
}
