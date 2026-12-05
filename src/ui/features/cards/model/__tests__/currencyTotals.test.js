import { describe, it, expect } from "vitest";
import { totalsByCurrency, formatTotals } from "../currencyTotals.js";

const m = (amount, currency) => ({ amount, currency });

describe("N9 totais por moeda", () => {
  it("one slice per currency, base first then alphabetical", () => {
    const t = totalsByCurrency([m(3119.19, "BRL"), m(312.4, "USD"), m(10, "EUR"), m(0.81, "BRL")], { base: "BRL" });
    expect(t.slices).toEqual([{ currency: "BRL", cents: 312000 }, { currency: "EUR", cents: 1000 }, { currency: "USD", cents: 31240 }]);
  });
  it("never sums two currencies", () => {
    const t = totalsByCurrency([m(100, "BRL"), m(100, "USD")], { base: "BRL" });
    expect(t.slices).toHaveLength(2);
    expect(formatTotals(t)).toBe("R$ 100,00 + US$ 100,00");
  });
  it("formats 'R$ X + US$ Y'", () => {
    expect(formatTotals(totalsByCurrency([m(3119.19, "BRL"), m(312.4, "USD")], { base: "BRL" }))).toBe("R$ 3.119,19 + US$ 312,40");
  });
  it("sums in cents without float drift", () => {
    const t = totalsByCurrency([m(0.1, "BRL"), m(0.2, "BRL")], { base: "BRL" });
    expect(t.slices[0].cents).toBe(30);
  });
  it("without base: alphabetical", () => {
    const t = totalsByCurrency([m(1, "USD"), m(1, "BRL")], {});
    expect(t.slices.map((s) => s.currency)).toEqual(["BRL", "USD"]);
  });
  it("empty or all-null is a dash, not zero", () => {
    expect(formatTotals(totalsByCurrency([], { base: "BRL" }))).toBe("—");
    expect(formatTotals(totalsByCurrency([m(null, "BRL"), m(null, "USD")], { base: "BRL" }))).toBe("—");
    expect(totalsByCurrency([m(null, "BRL")], {}).empty).toBe(true);
  });
  it("a null stays out of the sum and marks the total incomplete (T139)", () => {
    const t = totalsByCurrency([m(3119.19, "BRL"), m(null, "BRL")], { base: "BRL" });
    expect(t.incomplete).toBe(1);
    expect(t.slices).toEqual([{ currency: "BRL", cents: 311919 }]);
    expect(formatTotals(t)).toBe("R$ 3.119,19 · 1 cartão sem valor");
    expect(formatTotals(totalsByCurrency([m(5, "BRL"), m(null, "BRL"), m(null, "USD")], {}))).toBe("R$ 5,00 · 2 cartões sem valor");
  });
  it("'N cartões sem valor' counts distinct cards, not invoices", () => {
    const t = totalsByCurrency([m(10, "BRL"), { amount: null, currency: "BRL", owner: 1 }, { amount: null, currency: "BRL", owner: 1 }, { amount: null, currency: "BRL", owner: 2 }], { base: "BRL" });
    expect(t.incomplete).toBe(2);
    expect(formatTotals(t)).toBe("R$ 10,00 · 2 cartões sem valor");
  });
  it("a real zero is a value, not an absence", () => {
    const t = totalsByCurrency([m(0, "BRL")], {});
    expect(t.empty).toBe(false);
    expect(formatTotals(t)).toBe("R$ 0,00");
  });
  it("a value with no currency cannot be placed: incomplete, not summed into another currency", () => {
    const t = totalsByCurrency([m(10, "BRL"), { amount: 5 }], { base: "BRL" });
    expect(t.incomplete).toBe(1);
    expect(t.slices).toEqual([{ currency: "BRL", cents: 1000 }]);
  });
});
