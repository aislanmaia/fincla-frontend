import { describe, expect, it } from "vitest";

import { cycleOf } from "../InvoicesTab.jsx";
import { cycleWeeks } from "../../cards/model/ledger.js";

// BUG-06: the cycle the API draws (spending_pace) goes from the PREVIOUS closing day to the day BEFORE this closing day
// (a purchase on the closing day belongs to the next invoice). The fallback used by the Extrato must agree, or its weeks shift a day.
const card = { closing_day: 6, due_day: 13 };

describe("cycleOf (ciclo da fatura sem spending_pace)", () => {
  it("dezembro com fechamento no dia 6: 06/11 a 05/12, como a API e a aba Faturas", () => {
    expect(cycleOf(card, { year: 2026, month: 12 })).toEqual({ start: "2026-11-06", end: "2026-12-05" });
  });
  it("vira o ano e respeita mês curto", () => {
    expect(cycleOf(card, { year: 2027, month: 1 })).toEqual({ start: "2026-12-06", end: "2027-01-05" });
    expect(cycleOf({ closing_day: 31, due_day: 10 }, { year: 2026, month: 3 })).toEqual({ start: "2026-02-28", end: "2026-03-30" });
  });
  it("as semanas do Extrato saem iguais às da aba Faturas: 06–08/11 … 30/11–05/12", () => {
    const c = cycleOf(card, { year: 2026, month: 12 });
    const model = cycleWeeks({ cycleStart: c.start, cycleEnd: c.end, today: "2026-12-03", byWeek: [{ week_start: "2026-11-02", amount: { amount: "10.00", currency: "BRL" } }], currency: "BRL" });
    expect(model.weeks.map((w) => w.rangeLabel)).toEqual(["06–08/11", "09–15/11", "16–22/11", "23–29/11", "30/11–05/12"]);
  });
});
