import { describe, it, expect } from "vitest";
import { paidPeriod, futurePeriod, commitmentBars, categoryAverage } from "../commitmentsChart.js";

describe("N61 período do gráfico", () => {
  it("pagas: Nenhuma, 3, 6, 12", () => {
    expect(paidPeriod({ choice: "none" })).toEqual({ months: 0, label: "Nenhuma" });
    expect(paidPeriod({ choice: 6 })).toEqual({ months: 6, label: "Últimas 6 faturas" });
    expect(paidPeriod({ choice: 3 }).months).toBe(3);
    expect(paidPeriod({ choice: 12 }).months).toBe(12);
  });
  it("Desde o início: at most 24; more than 24 says 'Últimas 24 faturas'", () => {
    expect(paidPeriod({ choice: "all", invoicesSinceFirst: 9 })).toEqual({ months: 9, label: "Desde o início" });
    expect(paidPeriod({ choice: "all", invoicesSinceFirst: 24 })).toEqual({ months: 24, label: "Desde o início" });
    expect(paidPeriod({ choice: "all", invoicesSinceFirst: 31 })).toEqual({ months: 24, label: "Últimas 24 faturas" });
  });
  it("De/Até is limited to the first invoice and to 24", () => {
    const r = paidPeriod({ choice: { from: { year: 2025, month: 1 }, to: { year: 2026, month: 11 } }, firstInvoice: { year: 2025, month: 6 }, current: { year: 2026, month: 11 } });
    expect(r.from).toEqual({ year: 2025, month: 6 });
    expect(r.months).toBe(18);
    const big = paidPeriod({ choice: { from: { year: 2023, month: 1 }, to: { year: 2026, month: 11 } }, firstInvoice: { year: 2023, month: 1 }, current: { year: 2026, month: 11 } });
    expect(big.months).toBe(24);
  });
  it("De/Até counts back from the CURRENT month: months = from..current (cap 24), then filters [from, to]", () => {
    const cur = { year: 2026, month: 11 };
    const r = paidPeriod({ choice: { from: { year: 2025, month: 1 }, to: { year: 2025, month: 6 } }, firstInvoice: { year: 2024, month: 1 }, current: cur });
    expect(r).toMatchObject({ months: 23, from: { year: 2025, month: 1 }, to: { year: 2025, month: 6 }, label: "jan/25 a jun/25" });
  });
  it("De/Até whose from is beyond 24 months: the label shows the interval that really came", () => {
    const cur = { year: 2026, month: 11 };
    const r = paidPeriod({ choice: { from: { year: 2023, month: 1 }, to: { year: 2025, month: 6 } }, firstInvoice: { year: 2023, month: 1 }, current: cur });
    expect(r).toMatchObject({ months: 24, from: { year: 2024, month: 12 }, to: { year: 2025, month: 6 }, label: "dez/24 a jun/25" });
  });
  it("De/Até without the current month is not computable: null (current is required)", () => {
    expect(paidPeriod({ choice: { from: { year: 2025, month: 1 }, to: { year: 2025, month: 6 } }, firstInvoice: { year: 2024, month: 1 } })).toBeNull();
  });
  it("De/Até entirely beyond 24 months: empty, no inverted label", () => {
    const r = paidPeriod({ choice: { from: { year: 2023, month: 1 }, to: { year: 2023, month: 6 } }, firstInvoice: { year: 2023, month: 1 }, current: { year: 2026, month: 11 } });
    expect(r).toMatchObject({ empty: true, months: 24, label: null });
  });
  it("que vêm: 3, 6, 12, 24, until the last installment, a month — never above 24", () => {
    expect(futurePeriod({ choice: 6 }).months).toBe(6);
    expect(futurePeriod({ choice: 24 }).months).toBe(24);
    expect(futurePeriod({ choice: 40 })).toMatchObject({ months: 24, capped: true });
    const open = { year: 2026, month: 11 };
    expect(futurePeriod({ choice: "last", open, lastInvoice: { year: 2027, month: 7 } })).toMatchObject({ months: 8, capped: false });
    expect(futurePeriod({ choice: "last", open, lastInvoice: { year: 2029, month: 7 } })).toMatchObject({ months: 24, capped: true });
    expect(futurePeriod({ choice: "last", open, lastInvoice: null }).months).toBeNull();
  });
});

const h = (year, month, status, inst, rec, extra = {}) => ({ year, month, status, invoice_id: 100 + month, installments_amount: inst, recurring_charges_amount: rec, ...extra });
const e = (year, month, status, inst, posted, expected) => ({ invoice: { year, month }, status, installments_amount: inst, recurring_posted_amount: posted, expected_recurring_amount: expected });

describe("N62 gráfico 'Compromissos por fatura'", () => {
  const history = [h(2026, 9, "paid", "489.90", "50.00"), h(2026, 10, "paid", "489.90", "50.00")];
  const byInvoice = [e(2026, 11, "open", "764.07", "0.00", "0.00"), e(2026, 12, "forecast", "764.07", "0.00", "437.10")];
  const g = commitmentBars({ history, byInvoice, currency: "BRL" });
  it("one bar per invoice: installments + subscriptions; before the open one from history, the rest from by_invoice", () => {
    expect(g.bars.map((b) => [b.label, b.cents, b.phase])).toEqual([
      ["set", 53990, "paid"], ["out", 53990, "paid"], ["nov · atual", 76407, "current"], ["dez", 120117, "future"],
    ]);
    expect(g.bars[3]).toMatchObject({ installmentsCents: 76407, recurringCents: 43710 });
  });
  it("heights = value / max", () => {
    expect(g.bars[3].heightPct).toBe(100);
    expect(g.bars[0].heightPct).toBeCloseTo((539.9 / 1201.17) * 100, 6);
  });
  it("a closed or overdue unpaid invoice weighs like the current one, without '· atual'", () => {
    const r = commitmentBars({ history: [h(2026, 9, "closed", "10.00", "0.00"), h(2026, 10, "overdue", "10.00", "0.00", { is_overdue: true })], byInvoice: [e(2026, 11, "open", "1.00", "0.00", "0.00")], currency: "BRL" });
    expect(r.bars.map((b) => [b.label, b.phase])).toEqual([["set", "current"], ["out", "current"], ["nov · atual", "current"]]);
  });
  it("a month without invoice has no bar (never R$ 0,00)", () => {
    const r = commitmentBars({ history: [h(2026, 9, "paid", "10.00", "0.00"), h(2026, 10, null, null, null, { invoice_id: null })], byInvoice, currency: "BRL" });
    expect(r.bars.map((b) => b.label)).toEqual(["set", "nov · atual", "dez"]);
  });
  it("history entries that overlap by_invoice: by_invoice wins", () => {
    const r = commitmentBars({ history: [...history, h(2026, 11, "open", "1.00", "1.00")], byInvoice, currency: "BRL" });
    expect(r.bars.filter((b) => b.label.startsWith("nov"))).toHaveLength(1);
    expect(r.bars.find((b) => b.label.startsWith("nov")).cents).toBe(76407);
  });
  it("history with error (null): only open + future, flagged", () => {
    const r = commitmentBars({ history: null, byInvoice, currency: "BRL" });
    expect(r.bars.map((b) => b.label)).toEqual(["nov · atual", "dez"]);
    expect(r.historyMissing).toBe(true);
  });
  it("subscriptions unknown (BE-5 not live): the part is null and the total is not claimed (never 0)", () => {
    const r = commitmentBars({ history: [h(2026, 10, "paid", "100.00", null)], byInvoice, currency: "BRL" });
    expect(r.bars[0]).toMatchObject({ installmentsCents: 10000, recurringCents: null, partial: true, cents: null, valueText: "—", recurringText: "—", installmentsText: "R$ 100,00" });
    expect(r.bars[0].heightPct).toBeGreaterThan(0);
  });
  it("future entries with posted or expected recurring null: recurringCents null + partial", () => {
    for (const [posted, expected] of [[null, "0.00"], ["0.00", null], [null, null]]) {
      const r = commitmentBars({ history: [], byInvoice: [e(2026, 11, "open", "10.00", "0.00", "0.00"), e(2026, 12, "forecast", "50.00", posted, expected)], currency: "BRL" });
      expect(r.bars[1]).toMatchObject({ installmentsCents: 5000, recurringCents: null, partial: true, cents: null });
    }
  });
  it("a paid invoice between an overdue one and the open one does not vanish (by_invoice has no paid)", () => {
    const hist = [h(2026, 8, "paid", "10.00", "0.00"), h(2026, 9, "open", "10.00", "0.00"), h(2026, 10, "paid", "20.00", "0.00"), h(2026, 11, "open", "30.00", "0.00")];
    const by = [e(2026, 9, "overdue", "10.00", "0.00", "0.00"), e(2026, 11, "open", "30.00", "0.00", "0.00"), e(2026, 12, "forecast", "30.00", "0.00", "0.00")];
    const r = commitmentBars({ history: hist, byInvoice: by, currency: "BRL" });
    expect(r.bars.map((b) => [b.label, b.cents, b.phase])).toEqual([["ago", 1000, "paid"], ["set", 1000, "current"], ["out", 2000, "paid"], ["nov · atual", 3000, "current"], ["dez", 3000, "future"]]);
  });
  it("by_invoice with unknown amounts: no number invented", () => {
    const r = commitmentBars({ history: [], byInvoice: [e(2026, 11, "open", null, "0.00", "0.00")], currency: "BRL" });
    expect(r.bars[0]).toMatchObject({ installmentsCents: null, cents: null, heightPct: 0 });
  });
});

describe("N63 média por categoria", () => {
  const cat = (id, name, inst, rec) => ({ category_id: id, category_name: name, installments_amount: inst, recurring_charges_amount: rec });
  const hist = (month, cats, extra = {}) => ({ year: 2026, month, invoice_id: month, commitments_category_breakdown: cats, ...extra });
  const six = [
    hist(6, []), hist(7, []), hist(8, [cat("c", "Educação", "0.00", "30.00")]),
    hist(9, [cat("p", "Compras pessoais", "489.90", "0.00")]), hist(10, [cat("p", "Compras pessoais", "489.90", "0.00")]),
    hist(11, [cat("p", "Compras pessoais", "489.90", "0.00"), cat("c", "Educação", "0.00", "30.00")]),
  ];
  it("massa: Compras pessoais = 3 × 489,90 ÷ 6 = R$ 244,95; invoices without the category count in F", () => {
    const r = categoryAverage({ history: six, currency: "BRL" });
    expect(r.count).toBe(6);
    expect(r.rows.map((x) => [x.name, x.averageCents])).toEqual([["Compras pessoais", 24495], ["Educação", 1000]]);
    expect(r.title).toBe("Média por categoria · jun a nov");
  });
  it("months without an invoice are not in F", () => {
    const r = categoryAverage({ history: [...six, hist(12, [], { invoice_id: null })], currency: "BRL" });
    expect(r.count).toBe(6);
  });
  it("title: '{mmm} a {mmm}'; with the year only when it crosses a year", () => {
    expect(categoryAverage({ history: six, currency: "BRL" }).title).toBe("Média por categoria · jun a nov");
    const cross = [hist(12, []), { ...hist(1, []), year: 2027 }];
    expect(categoryAverage({ history: cross, currency: "BRL" }).title).toBe("Média por categoria · dez/26 a jan/27");
  });
  it("order by average desc; null category is 'Sem categoria'", () => {
    const r = categoryAverage({ history: [hist(10, [cat(null, null, "10.00", "0.00"), cat("a", "A", "20.00", "0.00")])], currency: "BRL" });
    expect(r.rows.map((x) => [x.name, x.averageCents])).toEqual([["A", 2000], ["Sem categoria", 1000]]);
  });
  it("an unknown part makes the average unknown (last), never 0", () => {
    const r = categoryAverage({ history: [hist(10, [cat("a", "A", "10.00", null), cat("b", "B", "5.00", "0.00")])], currency: "BRL" });
    expect(r.rows.map((x) => [x.name, x.averageCents])).toEqual([["B", 500], ["A", null]]);
  });
  it("rounds the average to the cent", () => {
    const r = categoryAverage({ history: [hist(9, [cat("a", "A", "0.01", "0.00")]), hist(10, []), hist(11, [])], currency: "BRL" });
    expect(r.rows[0].averageCents).toBe(0);
    const r2 = categoryAverage({ history: [hist(9, [cat("a", "A", "0.02", "0.00")]), hist(10, []), hist(11, [])], currency: "BRL" });
    expect(r2.rows[0].averageCents).toBe(1);
  });
  it("no invoices: null (the card goes away)", () => {
    expect(categoryAverage({ history: [], currency: "BRL" })).toBeNull();
    expect(categoryAverage({ history: null, currency: "BRL" })).toBeNull();
  });
});
