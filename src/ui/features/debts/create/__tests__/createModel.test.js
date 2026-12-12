import { describe, expect, it } from "vitest";
import {
  addMonthsKeepingDay, candidateMeta, dayBefore, quickBody, quickCreateBody, quickSteps, quickTotals,
  suggestedName, validateQuickStep, VALIDATION, typeByKey, createErrorText, CREATE_FAILED,
} from "../createModel.js";

const base = { type: "personal_loan", name: " Empréstimo pessoal ", currency: "BRL", installmentText: "612,40", remainingText: "13", nextDue: "2027-01-05", accountId: "a1", balanceDate: "2026-12-05" };

describe("R-CR1/R-CR2 tipo e nome", () => {
  it("mapeia tipo para product_type e sugere o nome", () => {
    expect(typeByKey("mortgage").label).toBe("Financiamento de imóvel");
    expect(suggestedName("personal_loan")).toBe("Empréstimo pessoal");
    expect(suggestedName("payroll_loan")).toBe("Consignado");
    expect(suggestedName("vehicle_loan")).toBe("Financiamento do carro");
    expect(suggestedName("mortgage")).toBe("Financiamento do imóvel");
    expect(suggestedName("other")).toBe("");
  });
});

describe("R-CR3 total e última data", () => {
  // DIVERGÊNCIA DA SPEC (reportada): CR4/R-CR3 escrevem "Última parcela em 05/12/2027", mas a própria regra
  // (próximo + (n−1) meses) dá 05/01/2028 para 13 parcelas a partir de 05/01/2027. Vale a regra.
  it("13 × 612,40 = 7.961,20; última = próximo + 12 meses (05/01/2028)", () => {
    expect(quickTotals(base)).toEqual({ count: 13, installment: "612.40", total: "7961.20", lastDate: "2028-01-05" });
  });
  it("n=1: a última é o próprio vencimento", () => {
    expect(quickTotals({ ...base, remainingText: "1" }).lastDate).toBe("2027-01-05");
  });
  it("dia 31 cai no último dia do mês", () => {
    expect(addMonthsKeepingDay("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonthsKeepingDay("2027-01-31", 12)).toBe("2028-01-31");
  });
  it("sem os três válidos, nada", () => {
    expect(quickTotals({ ...base, installmentText: "" })).toBeNull();
    expect(quickTotals({ ...base, remainingText: "0" })).toBeNull();
    expect(quickTotals({ ...base, nextDue: "" })).toBeNull();
  });
});

describe("R-CR5 véspera e R-CR6 passos", () => {
  it("05/01/2027 → 04/01/2027; 01/03 → 28/02", () => {
    expect(dayBefore("2027-01-05")).toBe("2027-01-04");
    expect(dayBefore("2027-03-01")).toBe("2027-02-28");
  });
  it("7 passos com candidata, 6 sem; revisão sempre a última", () => {
    expect(quickSteps({ hasCandidates: true })).toHaveLength(7);
    expect(quickSteps({ hasCandidates: false })).toHaveLength(6);
    expect(quickSteps({ hasCandidates: true }).at(-1)).toBe("review");
    expect(quickSteps({ hasCandidates: false })).not.toContain("adoption");
  });
});

describe("validações (B4 §6)", () => {
  it("passo de parcelas", () => {
    expect(validateQuickStep("installments", { ...base, installmentText: "", remainingText: "0", nextDue: "" })).toEqual({
      installment: VALIDATION.installment, remaining: VALIDATION.remaining, nextDue: VALIDATION.nextDue,
    });
    expect(validateQuickStep("installments", { ...base, totalText: "12" }).total).toBe(VALIDATION.totalBelowRemaining);
    expect(validateQuickStep("installments", { ...base, totalText: "24" })).toEqual({});
  });
  it("saldo: opcional, mas positivo quando digitado; 'não sei' ignora", () => {
    expect(validateQuickStep("balance", { ...base, balanceText: "" })).toEqual({});
    expect(validateQuickStep("balance", { ...base, balanceText: "0" })).toEqual({ balance: VALIDATION.balance });
    expect(validateQuickStep("balance", { ...base, balanceText: "0", dontKnowBalance: true })).toEqual({});
  });
  it("recorrência é obrigatória: undefined trava, null (nenhuma) libera", () => {
    expect(validateQuickStep("adoption", base)).toEqual({ adoption: VALIDATION.adoption });
    expect(validateQuickStep("adoption", { ...base, adoption: null })).toEqual({});
    expect(validateQuickStep("adoption", { ...base, adoption: "s1" })).toEqual({});
  });
  it("tipo, nome e conta", () => {
    expect(validateQuickStep("type", {})).toEqual({ type: "Escolha o tipo." });
    expect(validateQuickStep("name", { name: "  " })).toEqual({ name: "Dê um nome para a dívida." });
    expect(validateQuickStep("account", {})).toEqual({ account: "Escolha de onde sai a parcela." });
  });
});

describe("corpos E3/E4 do rápido", () => {
  it("sem saldo não manda balance; total do contrato só quando preenchido", () => {
    const body = quickBody({ ...base, balanceText: "" });
    expect(body).toEqual({ entry_mode: "quick", name: "Empréstimo pessoal", product_type: "personal_loan", installment_amount: "612.40", remaining_installments: 13, next_due_date: "2027-01-05", use_implied_rate: false });
    expect(quickBody({ ...base, totalText: "24" }).installments_total).toBe(24);
  });
  it("com saldo manda balance e balance_as_of; use_implied_rate acompanha o aceite", () => {
    const body = quickBody({ ...base, balanceText: "49.403,17", useImpliedRate: true });
    expect(body).toEqual({ entry_mode: "quick", name: "Empréstimo pessoal", product_type: "personal_loan", installment_amount: "612.40", remaining_installments: 13, next_due_date: "2027-01-05", use_implied_rate: true, balance: "49403.17", balance_as_of: "2026-12-05" });
  });
  it("gravar leva conta, modo de baixa, credor e a recorrência adotada", () => {
    const body = quickCreateBody({ ...base, counterparty: "Financeira Exemplo", settlementMode: "confirm", adoption: "s1" });
    expect(body).toMatchObject({ payment_account_id: "a1", settlement_mode: "confirm", counterparty_name: "Financeira Exemplo", adopt_series_id: "s1", currency: "BRL" });
    expect(quickCreateBody({ ...base, adoption: null })).not.toHaveProperty("adopt_series_id");
  });
});

describe("recorrência candidata", () => {
  it("meta com o motivo traduzido", () => {
    expect(candidateMeta({ day_of_month: 5, category: { name: "Financiamentos e dívidas" }, reasons: ["category", "same_amount", "same_day"] })).toBe("todo dia 5 · Financiamentos e dívidas · mesmo valor e mesmo dia");
    expect(candidateMeta({ day_of_month: 6, category: { name: "Transporte" }, reasons: ["similar_amount", "similar_day"] })).toBe("todo dia 6 · Transporte · valor e dia parecidos");
  });
  it("erro genérico vira a frase do cadastro", () => {
    expect(createErrorText("Não foi possível salvar. Tente de novo.")).toBe(CREATE_FAILED);
    expect(createErrorText("Escolha de qual conta saiu.")).toBe("Escolha de qual conta saiu.");
  });
});

describe("cheque especial (overdraft): três campos, sem parcelas", () => {
  const od = { type: "overdraft", name: " Cheque especial ", currency: "BRL", balanceText: "1.000,00", balanceDate: "2026-12-05", today: "2026-12-05", rateText: "8", dontKnowRate: false, counterparty: "", installmentText: "999", remainingText: "9", nextDue: "2027-01-05", accountId: "a1" };

  it("o tipo existe com o nome sugerido, e o cadastro completo não o oferece", async () => {
    const { QUICK_TYPES, COMPLETE_TYPES, isOverdraftType } = await import("../createModel.js");
    expect(QUICK_TYPES.find((t) => t.key === "overdraft")).toMatchObject({ label: "Cheque especial", suggestedName: "Cheque especial" });
    expect(COMPLETE_TYPES.map((t) => t.key)).not.toContain("overdraft");
    expect(suggestedName("overdraft")).toBe("Cheque especial");
    expect(isOverdraftType("overdraft")).toBe(true);
    expect(isOverdraftType("mortgage")).toBe(false);
  });

  it("passos: tipo, nome, os três campos e a revisão (sem parcelas, conta nem recorrência)", () => {
    expect(quickSteps({ hasCandidates: true, type: "overdraft" })).toEqual(["type", "name", "overdraft", "review"]);
    expect(quickSteps({ hasCandidates: false, type: "personal_loan" })).toEqual(["type", "name", "balance", "installments", "account", "review"]);
  });

  it("corpo: só saldo, data e a taxa mensal efetiva; nenhum campo de parcela vai", () => {
    expect(quickBody(od)).toEqual({
      entry_mode: "quick", name: "Cheque especial", product_type: "overdraft", balance: "1000.00", balance_as_of: "2026-12-05",
      rate: { value: "0.08", period: "month", basis: "effective" },
    });
    const keys = Object.keys(quickCreateBody({ ...od, counterparty: "Banco D", currency: "BRL" }));
    for (const forbidden of ["installment_amount", "remaining_installments", "installments_total", "next_due_date", "use_implied_rate", "payment_account_id", "settlement_mode"]) expect(keys).not.toContain(forbidden);
    expect(quickCreateBody({ ...od, counterparty: "Banco D", currency: "BRL" })).toMatchObject({ counterparty_name: "Banco D", currency: "BRL" });
  });

  it("“Não sei”: o corpo sai sem `rate` (a dívida nasce declarada; taxa nunca é inventada)", () => {
    const body = quickBody({ ...od, dontKnowRate: true, rateText: "" });
    expect(body).not.toHaveProperty("rate");
    expect(body.balance).toBe("1000.00");
  });

  it("taxa com vírgula: “1,5” vira 0.015", () => {
    expect(quickBody({ ...od, rateText: "1,5" }).rate.value).toBe("0.015");
  });

  it("valida saldo > 0, data até hoje e taxa > 0 até 20%, ou “Não sei”", () => {
    expect(validateQuickStep("overdraft", od)).toEqual({});
    expect(validateQuickStep("overdraft", { ...od, balanceText: "" })).toEqual({ balance: VALIDATION.overdraftBalance });
    expect(validateQuickStep("overdraft", { ...od, balanceText: "0,00" })).toEqual({ balance: VALIDATION.overdraftBalance });
    expect(validateQuickStep("overdraft", { ...od, balanceDate: "2026-12-06" })).toEqual({ balanceDate: VALIDATION.overdraftDate });
    expect(validateQuickStep("overdraft", { ...od, balanceDate: "" })).toEqual({ balanceDate: VALIDATION.overdraftDate });
    expect(validateQuickStep("overdraft", { ...od, rateText: "" })).toEqual({ rate: VALIDATION.overdraftRate });
    expect(validateQuickStep("overdraft", { ...od, rateText: "0" })).toEqual({ rate: VALIDATION.overdraftRate });
    expect(validateQuickStep("overdraft", { ...od, rateText: "20,5" })).toEqual({ rate: VALIDATION.overdraftRateMax });
    expect(validateQuickStep("overdraft", { ...od, rateText: "20" })).toEqual({});
    expect(validateQuickStep("overdraft", { ...od, rateText: "", dontKnowRate: true })).toEqual({});
  });

  it("(a) saldo com mais de 24 meses é recusado antes de ir ao servidor; o limite é hoje menos 24 meses", async () => {
    const { overdraftMinDate } = await import("../createModel.js");
    expect(overdraftMinDate("2026-12-05")).toBe("2024-12-05");
    expect(overdraftMinDate("2028-02-29")).toBe("2026-02-28");
    expect(validateQuickStep("overdraft", { ...od, balanceDate: "2024-12-05" })).toEqual({});
    expect(validateQuickStep("overdraft", { ...od, balanceDate: "2024-12-04" })).toEqual({ balanceDate: VALIDATION.overdraftTooOld });
    expect(VALIDATION.overdraftTooOld).toBe("Use um saldo dos últimos 2 anos");
  });

  it("tipo comum segue com o corpo de parcelas (nada mudou)", () => {
    expect(quickBody({ ...base, useImpliedRate: false })).toMatchObject({ installment_amount: "612.40", remaining_installments: 13 });
  });
});
