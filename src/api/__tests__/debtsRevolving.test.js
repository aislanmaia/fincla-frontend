import { beforeEach, describe, expect, it, vi } from "vitest";
import apiClient from "../client";
import family from "../__fixtures__/debt_family.example.json";
import * as api from "../debts";

vi.mock("../client", () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), request: vi.fn() } }));

beforeEach(() => { apiClient.get.mockReset(); apiClient.get.mockResolvedValue({ data: family.revolving_payoff, headers: {} }); });

describe("E31 GET /v1/debts/{id}/revolving-payoff", () => {
  it("pede o plano com a organização e o pagamento mensal, e devolve o corpo como veio", async () => {
    expect(await api.getRevolvingPayoff("org-1", "d-1", "300.00")).toBe(family.revolving_payoff);
    expect(apiClient.get).toHaveBeenLastCalledWith("/debts/d-1/revolving-payoff", { params: { organization_id: "org-1", monthly_payment: "300.00" }, signal: undefined });
  });
});

/** A cópia de `debt_family.example.json` é byte a byte a do BE (conferida com `cmp` na cópia, como as demais); estes testes só leem o arquivo copiado. */
describe("contrato do cheque especial (debt_family.example.json)", () => {
  it("o bloco `revolving` tem as chaves do guia e a taxa mensal efetiva", () => {
    const block = family.detail_overdraft_calculated.revolving;
    expect(Object.keys(block)).toEqual(["rate", "rate_annual", "anchor", "balance_today", "accrued_interest", "monthly_interest_now", "next_charge_date", "paid_since_anchor", "if_no_payment", "rate_above_legal_cap"]);
    expect(block.if_no_payment.map((h) => h.months)).toEqual([3, 6, 12]);
    expect(block.anchor.source).toBe("opening");
    expect(block.rate).toEqual({ value: "0.08", period: "month", basis: "effective" });
  });

  it("declarado: `amortization: declared`, sem taxa e `revolving: null`; calculado: `revolving` e `installment_amount: null`", () => {
    const declared = family.detail_overdraft_declared;
    expect(declared).toMatchObject({ product_type: "overdraft", amortization: "declared", rate: null, revolving: null, installment_amount: null });
    const calculated = family.detail_overdraft_calculated;
    expect(calculated).toMatchObject({ amortization: "revolving", installment_amount: null, terms_completeness: null });
    expect(family.preview_overdraft.schedule).toBeNull();
    expect(family.preview_overdraft.revolving.balance_today.amount).toBe(family.preview_overdraft.remaining.remaining_total.amount);
  });

  it("E31: as chaves do guia; não termina vem com resultado nulo (nunca 0)", () => {
    expect(Object.keys(family.revolving_payoff)).toEqual(["calculation", "as_of", "monthly_payment", "never_ends", "monthly_interest", "exceeds_horizon", "months", "payoff_date", "total_interest", "total_paid", "last_payment"]);
    expect(family.revolving_payoff).toMatchObject({ never_ends: false, exceeds_horizon: false, months: 5 });
  });
});
