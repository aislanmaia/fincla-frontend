import { describe, it, expect } from "vitest";
import {
  remainingInstallments, installmentLabel, installmentColumns, purchaseRemainingCents, lastInstallmentInvoice,
} from "../installments.js";

describe("N1 faltam N", () => {
  it("max(0, N - n), never counting the current installment", () => {
    expect(remainingInstallments(3, 10)).toBe(7);
    expect(remainingInstallments(10, 10)).toBe(0);
    expect(remainingInstallments(12, 10)).toBe(0);
    expect(remainingInstallments(1, 2)).toBe(1);
  });
  it("no installment data is null, not 0", () => {
    expect(remainingInstallments(null, 10)).toBeNull();
    expect(remainingInstallments(3, undefined)).toBeNull();
  });
  it("label: faltam / falta 1 / última", () => {
    expect(installmentLabel(3, 10)).toBe("3/10 · faltam 7");
    expect(installmentLabel(10, 10)).toBe("10/10 · última");
    expect(installmentLabel(1, 2)).toBe("1/2 · falta 1");
    expect(installmentLabel(9, 10)).toBe("9/10 · falta 1");
  });
  it("N <= 1 has no text; n > N shows n/N with no suffix", () => {
    expect(installmentLabel(1, 1)).toBeNull();
    expect(installmentLabel(1, 0)).toBeNull();
    expect(installmentLabel(null, null)).toBeNull();
    expect(installmentLabel(11, 10)).toBe("11/10");
  });
  it("Extrato columns: ratio and remaining apart, dash when there is no text", () => {
    expect(installmentColumns(3, 10)).toEqual({ ratio: "3/10", remaining: "faltam 7" });
    expect(installmentColumns(10, 10)).toEqual({ ratio: "10/10", remaining: "última" });
    expect(installmentColumns(1, 2)).toEqual({ ratio: "1/2", remaining: "falta 1" });
    expect(installmentColumns(1, 1)).toEqual({ ratio: "—", remaining: "—" });
    expect(installmentColumns(11, 10)).toEqual({ ratio: "11/10", remaining: "—" });
  });
});

const series = (id, amount) => ({ series_id: id, remaining_amount: amount });
const nov = { invoice: { year: 2026, month: 11 }, status: "open", installments: [
  { series_id: "nb", installment_number: 3, amount: 489.9 }, { series_id: "gel", installment_number: 4, amount: 274.17 }] };
const dez = { invoice: { year: 2026, month: 12 }, status: "forecast", installments: [
  { series_id: "nb", installment_number: 4, amount: 489.9 }, { series_id: "gel", installment_number: 5, amount: 274.17 }] };

describe("N2 valor que falta da compra", () => {
  const remaining = { complete: true, series: [series("nb", 3919.2), series("gel", 2467.49)] };
  it("remaining_amount of the series minus its installments in the unpaid invoices up to the open one", () => {
    expect(purchaseRemainingCents({ remainingBalance: remaining, byInvoice: [nov, dez], seriesId: "nb" })).toBe(342930);
    // 7 x 274,17 + 274,13: the last installment adjusts the cent; never installment x falta.
    expect(purchaseRemainingCents({ remainingBalance: remaining, byInvoice: [nov, dez], seriesId: "gel" })).toBe(219332);
  });
  it("a paid entry is never discounted", () => {
    const paid = { invoice: { year: 2026, month: 10 }, status: "paid", installments: [{ series_id: "nb", installment_number: 2, amount: 489.9 }] };
    const rem = { complete: true, series: [series("nb", 3919.2)] };
    expect(purchaseRemainingCents({ remainingBalance: rem, byInvoice: [paid, nov, dez], seriesId: "nb" })).toBe(342930);
  });
  it("a closed invoice before the open one also leaves the sum", () => {
    const venc = { invoice: { year: 2026, month: 10 }, status: "overdue", installments: [{ series_id: "nb", installment_number: 2, amount: 489.9 }] };
    const rem = { complete: true, series: [series("nb", 4409.1)] };
    expect(purchaseRemainingCents({ remainingBalance: rem, byInvoice: [venc, nov, dez], seriesId: "nb" })).toBe(342930);
  });
  it("incomplete, missing series or missing inventory is null, never a number", () => {
    expect(purchaseRemainingCents({ remainingBalance: { ...remaining, complete: false }, byInvoice: [nov], seriesId: "nb" })).toBeNull();
    expect(purchaseRemainingCents({ remainingBalance: remaining, byInvoice: [nov], seriesId: "zzz" })).toBeNull();
    expect(purchaseRemainingCents({ remainingBalance: remaining, byInvoice: null, seriesId: "nb" })).toBeNull();
    expect(purchaseRemainingCents({ remainingBalance: null, byInvoice: [nov], seriesId: "nb" })).toBeNull();
  });
  it("a series with an unknown amount is null, not 0", () => {
    const rem = { complete: true, series: [series("nb", null)] };
    expect(purchaseRemainingCents({ remainingBalance: rem, byInvoice: [nov], seriesId: "nb" })).toBeNull();
  });
});

describe("N3 última parcela", () => {
  it("last invoice = invoice of installment n + falta months, across the year", () => {
    expect(lastInstallmentInvoice({ invoice: { year: 2026, month: 11 }, n: 3, total: 10 })).toEqual({ year: 2027, month: 6 });
    expect(lastInstallmentInvoice({ invoice: { year: 2026, month: 11 }, n: 4, total: 12 })).toEqual({ year: 2027, month: 7 });
    expect(lastInstallmentInvoice({ invoice: { year: 2026, month: 12 }, n: 1, total: 2 })).toEqual({ year: 2027, month: 1 });
  });
  it("a moved installment breaks the sequence: the data wins over the count", () => {
    const byInvoice = [
      { invoice: { year: 2026, month: 11 }, installments: [{ series_id: "nb", installment_number: 3 }] },
      { invoice: { year: 2027, month: 8 }, installments: [{ series_id: "nb", installment_number: 10 }] },
    ];
    expect(lastInstallmentInvoice({ invoice: { year: 2026, month: 11 }, n: 3, total: 10, seriesId: "nb", byInvoice })).toEqual({ year: 2027, month: 8 });
  });
  it("without usable data it is null", () => {
    expect(lastInstallmentInvoice({ invoice: null, n: 3, total: 10 })).toBeNull();
    expect(lastInstallmentInvoice({ invoice: { year: 2026, month: 11 }, n: null, total: 10 })).toBeNull();
  });
});
