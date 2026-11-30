import { describe, expect, it } from "vitest";
import { cardProjection } from "../invoicesView.js";

const inv = (amount, over = {}) => ({ cardId: 1, status: "closed", amount, currency: "BRL", dueDate: "2026-04-20", ...over });
const BALANCES = [{ currency: "BRL", amount: 7748.4 }];

describe("cardProjection: saldo total − faturas ainda não pagas", () => {
  it("soma as não pagas (abertas e fechadas, vencidas ou não) e desconta do saldo; a paga não entra", () => {
    const r = cardProjection([inv(300.1), inv(399.9, { status: "open", cardId: 2 }), inv(5000, { status: "paid", cardId: 3 }), inv(10.5, { cardId: 4, isOverdue: true, dueDate: "2026-03-01" })], BALANCES, "BRL");
    expect(r.payTotal).toBeCloseTo(710.5, 10);
    expect(r.amount).toBeCloseTo(7037.9, 10);
    expect(r.currency).toBe("BRL");
  });

  it("centavos não acumulam erro de ponto flutuante (0,1 + 0,2)", () => {
    const r = cardProjection([inv(0.1), inv(0.2, { cardId: 2 })], [{ currency: "BRL", amount: 1 }], "BRL");
    expect(r.payTotal).toBe(0.3);
    expect(r.amount).toBe(0.7);
  });

  it("saldo menor que a fatura: a projeção é negativa (existe e tem sinal)", () => {
    expect(cardProjection([inv(900)], [{ currency: "BRL", amount: 500 }], "BRL").amount).toBe(-400);
  });

  it("um cartão que falhou na leitura deixa o total desconhecido: sem projeção, mesmo com as outras faturas lidas", () => {
    expect(cardProjection([inv(100)], BALANCES, "BRL", 1)).toBeNull();
    expect(cardProjection([inv(100)], BALANCES, "BRL", 0)).not.toBeNull();
  });

  it.each([
    ["sem fatura", [], BALANCES, "BRL"],
    ["tudo pago (nada a pagar)", [inv(100, { status: "paid" })], BALANCES, "BRL"],
    ["valor desconhecido", [inv(100), inv(null, { cardId: 2 })], BALANCES, "BRL"],
    ["total zero", [inv(0)], BALANCES, "BRL"],
    ["duas moedas nas faturas", [inv(100), inv(50, { cardId: 2, currency: "USD" })], BALANCES, "BRL"],
    ["moeda da fatura que não é a base", [inv(100, { currency: "USD" })], [{ currency: "USD", amount: 900 }], "BRL"],
    ["saldo desconhecido", [inv(100)], null, "BRL"],
    ["saldo em duas moedas", [inv(100)], [{ currency: "BRL", amount: 10 }, { currency: "USD", amount: 5 }], "BRL"],
    ["saldo em moeda que não é a base", [inv(100)], [{ currency: "USD", amount: 10 }], "BRL"],
    ["sem moeda base", [inv(100)], BALANCES, null],
  ])("%s: não há projeção (nunca zero)", (_, entries, balances, base) => {
    expect(cardProjection(entries, balances, base)).toBeNull();
  });
});
