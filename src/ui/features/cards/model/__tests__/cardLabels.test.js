import { describe, it, expect } from "vitest";
import {
  brandName, cardTitle, cardShortName, cardLine, invoiceDates, invoiceForDate, purchaseTodayShort, purchaseTodayLong, purchaseNextText,
} from "../cardLabels.js";

const principal = { id: 1, description: "Principal", brand: "mastercard", last4: "4821", closing_day: 30, due_day: 7, credit_limit: 8000, currency: "BRL" };
const loja = { id: 2, description: "Loja", brand: "elo", last4: "7710", closing_day: 10, due_day: 17, credit_limit: 1000, currency: "BRL" };

describe("N27 bandeira e linha do cartão", () => {
  it("brand names", () => {
    expect(brandName("mastercard")).toBe("Mastercard");
    expect(brandName("VISA")).toBe("Visa");
    expect(brandName("elo")).toBe("Elo");
    expect(brandName("amex")).toBe("American Express");
    expect(brandName("hipercard")).toBe("Hipercard");
    expect(brandName("diners")).toBe("Diners");
    expect(brandName("")).toBeNull();
    expect(brandName(null)).toBeNull();
  });
  it("massa", () => {
    expect(cardLine(principal).text).toBe("Mastercard · fecha dia 30 · vence dia 7 · limite R$ 8.000,00");
  });
  it("no limit, empty brand", () => {
    expect(cardLine({ ...principal, credit_limit: null }).text).toBe("Mastercard · fecha dia 30 · vence dia 7 · limite não informado");
    expect(cardLine({ ...principal, credit_limit: 0 }).text).toContain("limite não informado");
    expect(cardLine({ ...principal, brand: "" }).text).toBe("fecha dia 30 · vence dia 7 · limite R$ 8.000,00");
  });
  it("limit in the card's currency, never BRL", () => {
    expect(cardLine({ ...principal, currency: "USD" }).text).toContain("limite US$ 8.000,00");
  });
  it("future cycle rule", () => {
    const card = { ...principal, cycle_rules: [{ effective_year: 1900, effective_month: 1, due_day: 7, closing_day: 30 }, { effective_year: 2027, effective_month: 1, due_day: 10, closing_day: 3 }] };
    expect(cardLine(card, { currentInvoice: { year: 2026, month: 11 } }).futureRule).toBe("Da fatura de janeiro em diante: vence dia 10, fecha dia 3. Ver");
    expect(cardLine(card, { currentInvoice: { year: 2027, month: 1 } }).futureRule).toBeNull();
    expect(cardLine(principal, { currentInvoice: { year: 2026, month: 11 } }).futureRule).toBeNull();
  });
});

describe("N45 nome do cartão", () => {
  it("description + last4; without description the brand name", () => {
    expect(cardTitle(principal)).toBe("Principal ••4821");
    expect(cardTitle({ brand: "mastercard", last4: "4821", description: null })).toBe("Mastercard ••4821");
    expect(cardShortName({ brand: "visa", last4: "1093", description: "" })).toBe("Visa ••1093");
    expect(cardShortName(loja)).toBe("Loja");
  });
});

describe("ciclo por regra (T117)", () => {
  it("dates of an invoice: closing in its month, due next month when the due day is not after the closing day", () => {
    expect(invoiceDates(principal, { year: 2026, month: 11 })).toEqual({ closingDate: "2026-11-30", dueDate: "2026-12-07" });
    expect(invoiceDates(loja, { year: 2026, month: 12 })).toEqual({ closingDate: "2026-12-10", dueDate: "2026-12-17" });
  });
  it("day 31 in a 30-day month is the 30th", () => {
    expect(invoiceDates({ ...principal, closing_day: 31 }, { year: 2026, month: 11 }).closingDate).toBe("2026-11-30");
  });
  it("a future rule applies from its own invoice on", () => {
    const card = { ...principal, cycle_rules: [{ effective_year: 1900, effective_month: 1, due_day: 7, closing_day: 30 }, { effective_year: 2027, effective_month: 1, due_day: 10, closing_day: 3 }] };
    expect(invoiceDates(card, { year: 2026, month: 12 })).toEqual({ closingDate: "2026-12-30", dueDate: "2027-01-07" });
    expect(invoiceDates(card, { year: 2027, month: 1 })).toEqual({ closingDate: "2027-01-03", dueDate: "2027-01-10" });
  });
  it("which invoice a purchase of a day falls in", () => {
    expect(invoiceForDate(principal, "2026-11-27")).toEqual({ year: 2026, month: 11 });
    expect(invoiceForDate(principal, "2026-11-30")).toEqual({ year: 2026, month: 12 }); // no dia do fechamento já é a seguinte
    expect(invoiceForDate(principal, "2026-12-01")).toEqual({ year: 2026, month: 12 });
    expect(invoiceForDate(loja, "2026-11-27")).toEqual({ year: 2026, month: 12 });
    expect(invoiceForDate(loja, "2026-11-09")).toEqual({ year: 2026, month: 11 });
    expect(invoiceForDate(loja, "2026-11-10")).toEqual({ year: 2026, month: 12 });
    expect(invoiceForDate(loja, "2026-12-27")).toEqual({ year: 2027, month: 1 });
    expect(invoiceForDate({ id: 9 }, "2026-11-27")).toBeNull();
  });
});

describe("N28 compra hoje → fatura", () => {
  const today = "2026-11-27";
  it("short from the open invoice", () => {
    expect(purchaseTodayShort(principal, { invoice: { year: 2026, month: 11 }, today })).toBe("compra hoje → fatura de nov");
    expect(purchaseTodayShort(loja, { invoice: { year: 2026, month: 12 }, today })).toBe("compra hoje → fatura de dez");
  });
  it("empty open invoice: computed from the cycle rules", () => {
    expect(purchaseTodayShort(principal, { today })).toBe("compra hoje → fatura de nov");
    expect(purchaseTodayShort(loja, { today })).toBe("compra hoje → fatura de dez");
    expect(purchaseTodayShort({ id: 9 }, { today })).toBeNull();
  });
  it("long", () => {
    expect(purchaseTodayLong(principal, { invoice: { year: 2026, month: 11 }, today })).toBe("Fatura de novembro (fecha 30/11, vence 07/12).");
    expect(purchaseTodayLong(loja, { today })).toBe("Fatura de dezembro (fecha 10/12, vence 17/12).");
    expect(purchaseTodayLong(loja, { invoice: { year: 2026, month: 12 }, closingDate: "2026-12-11", dueDate: "2026-12-18", today })).toBe("Fatura de dezembro (fecha 11/12, vence 18/12).");
  });
});

describe("closing day: the purchase made ON it already belongs to the next invoice (backend rule)", () => {
  it("invoiceForDate and purchaseNextText with today = closing day", () => {
    expect(invoiceForDate(principal, "2026-11-29")).toEqual({ year: 2026, month: 11 });
    expect(invoiceForDate(principal, "2026-11-30")).toEqual({ year: 2026, month: 12 });
    expect(purchaseNextText(principal, { today: "2026-11-30" })).toBe("compras a partir de 30/12 entram na fatura de janeiro");
  });
});

describe("N29 compras a partir de", () => {
  const today = "2026-11-27";
  it("massa", () => {
    expect(purchaseNextText(principal, { invoice: { year: 2026, month: 11 }, closingDate: "2026-11-30", today })).toBe("compras a partir de 30/11 entram na fatura de dezembro");
    expect(purchaseNextText(loja, { invoice: { year: 2026, month: 12 }, closingDate: "2026-12-10", today })).toBe("compras a partir de 10/12 entram na fatura de janeiro");
  });
  it("year turn and computed closing", () => {
    expect(purchaseNextText({ ...principal, closing_day: 31 }, { invoice: { year: 2026, month: 12 }, today })).toBe("compras a partir de 31/12 entram na fatura de janeiro");
    expect(purchaseNextText(principal, { today })).toBe("compras a partir de 30/11 entram na fatura de dezembro");
  });
  it("day 31 in a 30-day month closes on the 30th", () => {
    expect(purchaseNextText({ ...principal, closing_day: 31 }, { invoice: { year: 2026, month: 11 }, today })).toBe("compras a partir de 30/11 entram na fatura de dezembro");
  });
});
