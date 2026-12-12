import { afterEach, describe, expect, it } from "vitest";

import { clearCurrencyRegistry, setCurrencyRegistry } from "../../../../money/currencyRegistry.js";
import { detailRows, pendingInstallments, termsFields } from "../debtDetailModel.js";

const m = (amount) => ({ amount, currency: "BRL" });
afterEach(() => clearCurrencyRegistry());

describe("pendingInstallments (D16)", () => {
  it("soma em centavos inteiros, sem erro de ponto flutuante", () => {
    const debt = { currency: "BRL", pending_confirmations: { installments: [{ amount: m("0.10") }, { amount: m("0.20") }, { amount: m("1873.47") }] } };
    expect(pendingInstallments(debt).total).toEqual(m("1873.77"));
  });
  it("valor ausente nunca vira zero: o total fica nulo", () => {
    const debt = { currency: "BRL", pending_confirmations: { installments: [{ amount: m("100.00") }, { amount: null }] } };
    const r = pendingInstallments(debt);
    expect(r.count).toBe(2);
    expect(r.total).toBeNull();
  });
  it("sem parcelas a confirmar: contagem 0 e total nulo", () => {
    expect(pendingInstallments({ currency: "BRL" })).toMatchObject({ count: 0, total: null });
  });
});

describe("nome da moeda nos Termos", () => {
  it("vem do registro de moedas, não de uma lista fixa", () => {
    setCurrencyRegistry([{ code: "CHF", name: "Franco suíço", symbol: "CHF", decimal_places: 2, is_active: true }]);
    const fields = termsFields({ currency: "CHF", terms: { jurisdiction: "BR", version: 1 }, settlement_mode: "auto" });
    expect(fields.find((f) => f.key === "currency").value).toContain("Franco suíço");
  });
});

describe("dívida quitada nunca mostra juros a correr", () => {
  it("detailRows sem a linha de juros mesmo que o BE mande valor diferente de zero", () => {
    const debt = { currency: "BRL", status: "settled", future_interest: { amount: "123.45", currency: "BRL" }, installments: { paid: 48, total: 48, remaining: 0 } };
    expect(detailRows(debt).map((r) => r.key)).not.toContain("interest");
    expect(detailRows({ ...debt, status: "active", calculation: { status: "ok" } }).map((r) => r.key)).toContain("interest");
  });
});
