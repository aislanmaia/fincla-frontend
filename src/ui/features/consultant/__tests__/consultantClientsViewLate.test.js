import { describe, expect, it } from "vitest";

import { hasLateDebt, lateDebtSentence, riskSituationText } from "../consultantClientsView.js";
import { loansClientRow } from "../consultantFormat.js";

describe("late debt helpers", () => {
  const late = (n, extra = {}) => ({
    late_debt_installments: n,
    first_late_debt: { debt_id: "d", debt_name: "Carro", due_date: "2026-11-05", amount: 1 },
    ...extra,
  });

  it("builds the sentence with and without 'e mais N'", () => {
    expect(lateDebtSentence(late(1))).toBe("Parcela de Carro venceu em 05/11");
    expect(lateDebtSentence(late(4))).toBe("Parcela de Carro venceu em 05/11 e mais 3");
    expect(lateDebtSentence({ late_debt_installments: 0 })).toBeNull();
    expect(lateDebtSentence({})).toBeNull();
    expect(hasLateDebt({})).toBe(false);
  });

  it("falls back to a count when the first late debt is missing", () => {
    expect(lateDebtSentence({ late_debt_installments: 2 })).toBe("2 parcelas de dívida atrasadas");
  });

  it("never lets a technical prefix through and drops the backend suffix", () => {
    expect(riskSituationText({ main_situation: "debt_late: parcela de X venceu em 01/01" })).toBeNull();
    expect(riskSituationText({ main_situation: "debt_incomplete: conta incompleta" })).toBeNull();
    expect(riskSituationText({ main_situation: "endividamento 80% (limite 70%); parcela atrasada: Carro (venceu 05/11)" })).toBe(
      "endividamento 80% (limite 70%)",
    );
    expect(riskSituationText({ main_situation: "gasto > renda" })).toBe("gasto > renda");
  });

  it("loansClientRow: null is a dash, floor gets ≥, status by priority", () => {
    const fmt = (v) => `R$ ${v}`;
    expect(loansClientRow({ client_name: "A", loans_debt: null, loans_complete: false, late_installments: 0 }, "BRL", fmt)).toMatchObject({ owed: "—", status: "Conta incompleta" });
    expect(loansClientRow({ client_name: "A", loans_debt: 5, loans_complete: false, late_installments: 1 }, "BRL", fmt)).toMatchObject({ owed: "≥ R$ 5", status: "1 parcela atrasada", late: true });
    expect(loansClientRow({ client_name: "A", loans_debt: 0, loans_complete: true, late_installments: 0 }, "BRL", fmt)).toMatchObject({ owed: "R$ 0", status: "Em dia" });
  });
});
