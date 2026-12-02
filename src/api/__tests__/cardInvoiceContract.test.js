/**
 * O contrato da fatura do cartão (`InvoiceResponse` e item do `history`), preso ao exemplo do backend.
 *
 * `card_invoice.example.json` é cópia byte a byte de `fincla-api/docs/contracts/card_invoice.example.json`.
 * Aqui: `last_reconciliation` (BE-15) chega ao que a tela lê e alimenta o selo da conferência (N65).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import apiClient from "../client";
import exemplo from "../__fixtures__/card_invoice.example.json";
import { getCreditCardInvoice, getCurrentCreditCardInvoice, getInvoiceHistory } from "../creditCards";
import { reconciliationState } from "../../ui/features/cards/model/invoiceStatus.js";

vi.mock("../client", () => ({ default: { get: vi.fn() } }));
beforeEach(() => apiClient.get.mockReset());

describe("last_reconciliation na fatura", () => {
  it("a fatura do mês traz a conferência mais recente e o selo sai de 'Diferença de R$ 12,34'", async () => {
    apiClient.get.mockResolvedValueOnce({ data: exemplo.invoice });
    const inv = await getCreditCardInvoice(7, 2026, 11, "org-1");
    expect(inv.last_reconciliation).toMatchObject({ import_id: "0b6f3c1e-8a42-4d57-9e10-6a7b8c9d0e1f", concluded_at: "2026-11-26T14:03:11Z" });
    const state = reconciliationState(inv.last_reconciliation, "BRL");
    expect(state).toMatchObject({ kind: "diferenca", differenceCents: 1234, date: "26/11" });
    expect(state.text).toBe("⚠ Diferença de R$ 12,34 com a fatura do banco · conferida em 26/11");
  });
  it("a fatura atual traz o mesmo campo", async () => {
    apiClient.get.mockResolvedValueOnce({ data: exemplo.invoice });
    expect((await getCurrentCreditCardInvoice(7, "org-1")).last_reconciliation.concluded_at).toBe("2026-11-26T14:03:11Z");
  });
  it("o item do histórico traz o campo", async () => {
    apiClient.get.mockResolvedValueOnce({ data: { monthly_data: [exemplo.history_item] } });
    const h = await getInvoiceHistory(7, "org-1", 6);
    expect(h.monthly_data[0].last_reconciliation.import_id).toBe("0b6f3c1e-8a42-4d57-9e10-6a7b8c9d0e1f");
  });
  it("nunca conferida (null) é 'nunca'; campo ausente (resposta antiga) continua desconhecido (undefined), não 'nunca'", async () => {
    const { last_reconciliation, ...semCampo } = exemplo.invoice;
    apiClient.get.mockResolvedValueOnce({ data: { ...exemplo.invoice, last_reconciliation: null } });
    expect(reconciliationState((await getCreditCardInvoice(7, 2026, 11, "org-1")).last_reconciliation)).toEqual({ kind: "nunca" });
    apiClient.get.mockResolvedValueOnce({ data: semCampo });
    expect((await getCreditCardInvoice(7, 2026, 11, "org-1")).last_reconciliation).toBeUndefined();
  });
  it("diferença nula é 'sem valor', nunca 'conferida sem diferença'", () => {
    const rec = { ...exemplo.invoice.last_reconciliation, final_difference: null };
    expect(reconciliationState(rec, "BRL").kind).toBe("sem-valor");
  });
  it("diferença zero é 'ok'", () => {
    const rec = { ...exemplo.invoice.last_reconciliation, final_difference: { amount: "0.00", currency: "BRL" } };
    expect(reconciliationState(rec, "BRL").kind).toBe("ok");
  });
});

describe("chamadas antigas continuam iguais", () => {
  it("a leitura da fatura manda os mesmos parâmetros de antes (sem campos novos)", async () => {
    apiClient.get.mockResolvedValueOnce({ data: exemplo.invoice });
    const inv = await getCreditCardInvoice(7, 2026, 11, "org-1");
    expect(apiClient.get).toHaveBeenCalledWith("/credit-cards/7/invoices/2026/11", { params: { organization_id: "org-1" } });
    expect(inv.total_amount).toBe(764.07);
    expect(inv.currency).toBe("BRL");
  });
});
