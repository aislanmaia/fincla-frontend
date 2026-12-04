import { describe, expect, it } from "vitest";

import { purchaseOf } from "../../../cardCommitments/InstallmentLadder.jsx";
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

  it("valor inicial parcelada: o original_total que a API manda, sem parcela × N (o arredondamento da última parcela)", () => {
    const tx = { ...PARCELADA, original_total: money(4899.07) };
    const { preConfig } = refundOfPurchase({ card: CARD, transaction: tx });
    expect(preConfig.valorInicial).toBe(4899.07);
    expect(preConfig.refundLinkedTx.val).toBe(4899.07);
  });

  it("parcelada sem original_total: parcela × N (não há campo confiável)", () => {
    expect(refundOfPurchase({ card: CARD, transaction: PARCELADA }).preConfig.valorInicial).toBe(4899);
  });

  it("pelo caminho real da tela de Compromissos (purchaseOf): o total que a API manda, 4.899,07 e não 4.899", () => {
    const item = { transaction_id: 909, series_id: "s1", description: "Notebook", purchase_date: "2026-09-05", due_date: "2026-12-07", installment_number: 3, total_installments: 10, amount: money(489.9), original_total: money(4899.07) };
    const transaction = purchaseOf(item, { year: 2026, month: 12 });
    expect(refundOfPurchase({ card: CARD, transaction }).preConfig.valorInicial).toBe(4899.07);
  });

  it("sem original_total mas com installment_info, o `value` da linha é o total (o painel o trata assim)", () => {
    const tx = { ...PARCELADA, value: money(4899.07), original_total: undefined };
    expect(refundOfPurchase({ card: CARD, transaction: tx }).preConfig.valorInicial).toBe(4899.07);
  });
});
