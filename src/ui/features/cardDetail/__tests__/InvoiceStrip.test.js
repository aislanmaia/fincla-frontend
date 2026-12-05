import { describe, expect, it } from "vitest";

import { toInvoice } from "../../cards/model/invoiceStatus.js";
import { stripTiles } from "../InvoiceStrip.jsx";

const money = (amount) => ({ amount: Number(amount).toFixed(2), currency: "BRL" });
const TODAY = "2026-11-27";
const inv = (year, month, extra = {}) => ({
  ...toInvoice({ year, month, status: "open", closing_date: `${year}-${String(month).padStart(2, "0")}-30`, due_date: `${month === 12 ? year + 1 : year}-${String(month === 12 ? 1 : month + 1).padStart(2, "0")}-07`, total_amount: money(100), items_count: 3, ...extra }, "BRL", { today: TODAY }),
  invoiceId: year * 100 + month,
});
const entry = (year, month, extra = {}) => ({ invoice: { year, month }, status: "forecast", installments_amount: money(764.07), posted_amount: money(764.07), projected_total: money(1201.17), ...extra });
const keys = (tiles) => tiles.map((t) => `${t.kind}:${t.year}-${t.month}`);

describe("stripTiles (LF.02–LF.12): pagas → aberta → previstas → link", () => {
  const history = [inv(2026, 9, { status: "paid", paid_date: "2026-10-07" }), inv(2026, 10, { status: "paid", paid_date: "2026-11-07" }), inv(2026, 11)];

  it("ordena paga, aberta, previstas e o link 'até {mmm/aa} →' da última entrada com parcelas (D31)", () => {
    const byInvoice = [
      { invoice: { year: 2026, month: 11 }, status: "open", installments_amount: money(764.07) },
      entry(2026, 12), entry(2027, 1), entry(2027, 2),
      entry(2027, 7, { installments_amount: money(489.9) }), entry(2027, 8, { installments_amount: money(0) }),
    ];
    const { tiles, link } = stripTiles({ invoices: history, byInvoice, today: TODAY });
    expect(keys(tiles)).toEqual(["past:2026-9", "past:2026-10", "open:2026-11", "forecast:2026-12", "forecast:2027-1"]);
    expect(link).toEqual({ label: "até jul/27 →", hint: "ver em Compromissos" });
  });

  it("a tile 'prevista' vale projected_total e a linha menor, posted_amount (D29/D30), nunca a soma de outra coisa", () => {
    const byInvoice = [entry(2026, 12, { projected_total: money(1201.17), posted_amount: money(764.07) })];
    const { tiles } = stripTiles({ invoices: history, byInvoice, today: TODAY });
    const forecast = tiles.find((t) => t.kind === "forecast");
    expect(forecast.totalCents).toBe(120117);
    expect(forecast.postedCents).toBe(76407);
  });

  it("projected_total ausente fica null (nunca R$ 0,00)", () => {
    const { tiles } = stripTiles({ invoices: history, byInvoice: [entry(2026, 12, { projected_total: null, posted_amount: undefined })], today: TODAY });
    const forecast = tiles.find((t) => t.kind === "forecast");
    expect(forecast.totalCents).toBeNull();
    expect(forecast.postedCents).toBeNull();
  });

  it("sem by_invoice (falhou): só passadas e atual, sem previstas e sem link", () => {
    const { tiles, link } = stripTiles({ invoices: history, byInvoice: null, today: TODAY });
    expect(keys(tiles)).toEqual(["past:2026-9", "past:2026-10", "open:2026-11"]);
    expect(link).toBeNull();
  });

  it("sem parcelas à frente o link some", () => {
    const { link } = stripTiles({ invoices: history, byInvoice: [entry(2026, 12, { installments_amount: money(0) })], today: TODAY });
    expect(link).toBeNull();
  });

  it("mês sem fatura não vira tile (nunca R$ 0,00); sem nada, a linha fica vazia", () => {
    expect(stripTiles({ invoices: [], byInvoice: [], today: TODAY }).tiles).toEqual([]);
  });

  it("vencida mais antiga continua na linha mesmo com muitas pagas depois; pagas antigas saem", () => {
    const many = [
      inv(2026, 3, { status: "open", is_overdue: true, days_overdue: 200 }),
      ...[4, 5, 6, 7, 8].map((m) => inv(2026, m, { status: "paid", paid_date: "2026-09-01" })),
      inv(2026, 11),
    ];
    const { tiles } = stripTiles({ invoices: many, byInvoice: [], today: TODAY });
    expect(keys(tiles)).toEqual(["past:2026-3", "past:2026-6", "past:2026-7", "past:2026-8", "open:2026-11"]);
  });

  it("a fatura escolhida que ficou de fora (Ver todas as faturas, barra da Evolução) entra na ordem certa", () => {
    const { tiles } = stripTiles({ invoices: history, byInvoice: [entry(2026, 12), entry(2027, 1), entry(2027, 2)], today: TODAY, selected: { year: 2027, month: 2 } });
    expect(keys(tiles)).toEqual(["past:2026-9", "past:2026-10", "open:2026-11", "forecast:2026-12", "forecast:2027-1", "forecast:2027-2"]);
  });
  it("aberta que só existe em by_invoice (sem lançamento): tile 'aberta' sem valor ('—'), e previsto 0 sem nada lançado não vira tile", () => {
    const zero = { installments_amount: money(0), posted_amount: money(0), projected_total: money(0) };
    const byInvoice = [
      { invoice: { year: 2026, month: 12 }, status: "closed" }, { invoice: { year: 2027, month: 1 }, status: "open", ...zero },
      entry(2027, 2, { ...zero, status: "forecast" }), entry(2027, 3, { projected_total: money(0), posted_amount: money(10) }),
    ];
    const { tiles } = stripTiles({ invoices: [inv(2026, 9, { status: "paid", paid_date: "2026-10-07" })], byInvoice, today: TODAY });
    expect(keys(tiles)).toEqual(["past:2026-9", "open:2027-1", "forecast:2027-3"]);
    const open = tiles.find((t) => t.kind === "open");
    expect(open.totalCents).toBeNull();
    expect(open.situation.label).toBe("Sem compras neste ciclo");
  });

  it("previsto null (não sei) continua tile: ausência não é 'mês sem nada'", () => {
    const { tiles } = stripTiles({ invoices: [], byInvoice: [entry(2027, 2, { projected_total: null, posted_amount: money(0) })], today: TODAY });
    expect(keys(tiles)).toEqual(["forecast:2027-2"]);
  });

  it("by_invoice 'open' de um mês que já tem fatura na lista (paga/fechada) não cria tile aberta", () => {
    const { tiles } = stripTiles({ invoices: [inv(2026, 10, { status: "paid", paid_date: "2026-11-07" })], byInvoice: [{ invoice: { year: 2026, month: 10 }, status: "open", posted_amount: money(0), projected_total: money(0) }], today: TODAY });
    expect(keys(tiles)).toEqual(["past:2026-10"]);
  });
});
