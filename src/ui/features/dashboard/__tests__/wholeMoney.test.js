import { describe, expect, it } from "vitest";
import { roundWhole, wholeText } from "../wholeMoney.js";
import { moneyRound, signedWhole, wholeIn } from "../overviewAlertsView.js";

describe("roundWhole: meio para longe do zero, sem −0", () => {
  it.each([
    [2.5, 3], [-2.5, -3], [2.49, 2], [-2.49, -2], [0.5, 1], [-0.4, 0], [0, 0], [1234.5, 1235], [-1234.5, -1235],
  ])("%s -> %s", (input, expected) => {
    expect(Object.is(roundWhole(input), expected)).toBe(true);
  });
});

describe("wholeText: tira o ',00' do fim e usa o formatador que recebe", () => {
  const fmt = (v) => `R$ ${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2 }).format(v)}`;
  it.each([[2464, "R$ 2.464"], [-2.5, "R$ -3"], [1999.6, "R$ 2.000"], [0.2, "R$ 0"]])("%s -> %s", (v, text) => {
    expect(wholeText(fmt, v)).toBe(text);
  });
});

// Revisão de conjunto, achado 14: o mesmo −R$ 2,50 não pode sair "−R$ 2" num lugar e "R$ 3" em outro.
describe("as três escritas do avisos usam a mesma regra", () => {
  it("−2,50 vira 3 (magnitude) em moneyRound, signedWhole e wholeIn", () => {
    expect(moneyRound({ amount: "-2.50", currency: "BRL" })).toMatch(/3$/);
    expect(signedWhole(-2.5, "BRL")).toMatch(/3$/);
    expect(wholeIn(-2.5, "BRL")).toMatch(/3$/);
    expect(moneyRound({ amount: "2.50", currency: "BRL" })).toMatch(/3$/);
  });
});
