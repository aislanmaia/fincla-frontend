import { describe, expect, it } from "vitest";

import { purchaseOf } from "../InstallmentLadder.jsx";

const money = (amount) => ({ amount, currency: "BRL" });
const item = { transaction_id: 7, series_id: "s1", description: "Notebook", amount: money("489.90"), original_total: money("4899.00"), installment_number: 3, total_installments: 10, purchase_date: "2026-09-12", due_date: "2026-11-13" };

describe("purchaseOf: a compra que Compromissos entrega às ações", () => {
  it("traz o original_total (o estorno sugere o total da compra, não parcela × N)", () => {
    expect(purchaseOf(item, { year: 2026, month: 11 }).original_total).toEqual(money("4899.00"));
  });
  it("sem original_total no dado: null (ausência não vira zero nem parcela)", () => {
    const { original_total, ...rest } = item;
    expect(purchaseOf(rest, { year: 2026, month: 11 }).original_total).toBeNull();
  });
});
