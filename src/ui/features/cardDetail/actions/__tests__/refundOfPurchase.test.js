import { describe, expect, it } from "vitest";

import { refundOfPurchase } from "../refundOfPurchase.js";

const money = (a) => ({ amount: Number(a).toFixed(2), currency: "BRL" });
const CARD = { id: 1, public_id: "pub-1" };
const PARCELADA = { id: 909, description: "Notebook", date: "2026-12-07T00:00:00", value: money(489.9), original_total: null, installment_info: [{ installment_number: 3, total_installments: 10, amount: money(489.9), purchase_date: "2026-09-05", due_date: "2026-12-07" }] };

describe("refundOfPurchase: a compra ligada ao estorno", () => {
  it("parcelada: a data é a da COMPRA (installment_info[0].purchase_date), não a da parcela", () => {
    expect(refundOfPurchase({ card: CARD, transaction: PARCELADA }).preConfig.refundLinkedTx.dateLabel).toBe("05/09/2026");
  });

  it("parcelada sem purchase_date: cai na data da transação", () => {
    const tx = { ...PARCELADA, installment_info: [{ ...PARCELADA.installment_info[0], purchase_date: null }] };
    expect(refundOfPurchase({ card: CARD, transaction: tx }).preConfig.refundLinkedTx.dateLabel).toBe("07/12/2026");
  });

  it("à vista: a data é a da transação", () => {
    const tx = { id: 906, description: "Mercado", date: "2026-11-06T12:00:00", value: money(230), installment_info: null };
    expect(refundOfPurchase({ card: CARD, transaction: tx }).preConfig.refundLinkedTx.dateLabel).toBe("06/11/2026");
  });

});
