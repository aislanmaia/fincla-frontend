import { describe, it, expect } from "vitest";
import { upcomingBars } from "../upcomingChart.js";

const e = (year, month, status, amount) => ({ invoice: { year, month }, status, installments_amount: amount });
const principal = [
  e(2026, 11, "open", "764.07"),
  ...[12, 1, 2, 3, 4, 5, 6].map((m) => e(m === 12 ? 2026 : 2027, m, "forecast", "764.07")),
  e(2027, 7, "forecast", "274.13"),
  e(2027, 8, "forecast", "0.00"),
];

describe("N26 gráfico 'Parcelas que ainda vêm'", () => {
  it("Principal: 9 bars from nov/26 to jul/27, the open one is current", () => {
    const g = upcomingBars(principal, { currency: "BRL" });
    expect(g.bars).toHaveLength(9);
    expect(g.bars.map((b) => `${b.label}/${b.year}`)).toEqual(["nov/2026", "dez/2026", "jan/2027", "fev/2027", "mar/2027", "abr/2027", "mai/2027", "jun/2027", "jul/2027"]);
    expect(g.bars[0]).toMatchObject({ isCurrent: true, cents: 76407, heightPct: 100, valueText: "R$ 764,07" });
    expect(g.bars.slice(1).every((b) => !b.isCurrent)).toBe(true);
    expect(g.bars[8]).toMatchObject({ cents: 27413, valueText: "R$ 274,13" });
    expect(g.bars[8].heightPct).toBeCloseTo((274.13 / 764.07) * 100, 6);
    expect(g.currentLabel).toBe("Fatura de novembro · atual R$ 764,07");
  });
  it("Loja: starts at the open invoice (the overdue one before it is not a bar)", () => {
    const g = upcomingBars([e(2026, 11, "overdue", "0.00"), e(2026, 12, "open", "233.30"), e(2027, 1, "forecast", "233.30")], { currency: "BRL" });
    expect(g.bars.map((b) => [b.label, b.cents, b.isCurrent])).toEqual([["dez", 23330, true], ["jan", 23330, false]]);
  });
  it("a bar is never lower than 10%", () => {
    const g = upcomingBars([e(2026, 11, "open", "1000.00"), e(2026, 12, "forecast", "0.50")], { currency: "BRL" });
    expect(g.bars[1].heightPct).toBe(10);
  });
  it("invoices without installments are not bars", () => {
    const g = upcomingBars([e(2026, 11, "open", "0.00"), e(2026, 12, "forecast", "50.00")], { currency: "BRL" });
    expect(g.bars.map((b) => b.label)).toEqual(["dez"]);
    expect(g.currentLabel).toBe("Fatura de novembro · atual R$ 0,00");
  });
  it("no installments at all", () => {
    expect(upcomingBars([e(2026, 11, "open", "0.00"), e(2026, 12, "forecast", "0.00")], { currency: "BRL" })).toMatchObject({ bars: [], empty: true, emptyText: "Nenhuma compra parcelada neste cartão." });
  });
  it("by_invoice not loaded is null, not empty", () => {
    expect(upcomingBars(null, { currency: "BRL" })).toBeNull();
  });
  it("an unknown amount is not a bar and not a zero; it is flagged", () => {
    const g = upcomingBars([e(2026, 11, "open", "10.00"), e(2026, 12, "forecast", null)], { currency: "BRL" });
    expect(g.bars).toHaveLength(1);
    expect(g.hasUnknown).toBe(true);
  });
  it("the current label of an unknown open amount is a dash", () => {
    expect(upcomingBars([e(2026, 11, "open", null), e(2026, 12, "forecast", "5.00")], { currency: "BRL" }).currentLabel).toBe("Fatura de novembro · atual —");
  });
  it("last installment beyond the chart: T146 pointer", () => {
    const g = upcomingBars(principal, { currency: "BRL", lastInvoice: { year: 2027, month: 9 } });
    expect(g.moreAfter).toBe("Há mais parcelas depois deste gráfico. Ver em Compromissos");
    expect(upcomingBars(principal, { currency: "BRL", lastInvoice: { year: 2027, month: 8 } }).moreAfter).toBeNull();
    expect(upcomingBars(principal, { currency: "BRL" }).moreAfter).toBeNull();
  });
});
