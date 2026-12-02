/**
 * O contrato do cartão (`CreditCardResponse`) com `future_installments` (BE-9), preso ao exemplo do backend.
 *
 * `credit_card.example.json` é cópia byte a byte de `fincla-api/docs/contracts/credit_card.example.json`.
 * Aqui: o que a tela deriva do campo (N8: parcelas futuras = `future_installments.amount`).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import apiClient from "../client";
import exemplo from "../__fixtures__/credit_card.example.json";
import futuros from "../__fixtures__/card_future_commitments.example.json";
import { getCreditCard, listCreditCards, getFutureCommitments } from "../creditCards";
import { futureInstallmentsCents } from "../../ui/features/cards/model/limit.js";
import { toCents } from "../../ui/features/cards/model/format.js";

vi.mock("../client", () => ({ default: { get: vi.fn() } }));
beforeEach(() => apiClient.get.mockReset());

describe("future_installments no cartão", () => {
  it("chega com o valor e a fatura da última parcela (jul/27)", async () => {
    apiClient.get.mockResolvedValueOnce({ data: structuredClone(exemplo) });
    const card = await getCreditCard(7, "org-1");
    expect(toCents(card.future_installments.amount)).toBe(562262);
    expect(card.future_installments.last_invoice).toEqual({ year: 2027, month: 7 });
  });
  it("a lista de cartões traz o campo em cada cartão", async () => {
    apiClient.get.mockResolvedValueOnce({ data: [structuredClone(exemplo)] });
    const [card] = await listCreditCards("org-1");
    expect(toCents(card.future_installments.amount)).toBe(562262);
  });
  it("N8: o campo do cartão é o mesmo número que a conta do compromisso (Σ remaining − parcelas até a aberta)", async () => {
    apiClient.get.mockResolvedValueOnce({ data: structuredClone(futuros) });
    const f = await getFutureCommitments(7, "org-1", 6, true, true);
    apiClient.get.mockResolvedValueOnce({ data: structuredClone(exemplo) });
    const card = await getCreditCard(7, "org-1");
    expect(toCents(card.future_installments.amount)).toBe(futureInstallmentsCents({ remainingBalance: f.remaining_balance, byInvoice: f.by_invoice }));
  });
  it("uso do limite = parcelas futuras + parcelas da fatura aberta (5.622,62 + 764,07 = 6.386,69)", async () => {
    apiClient.get.mockResolvedValueOnce({ data: structuredClone(exemplo) });
    const card = await getCreditCard(7, "org-1");
    expect(toCents(card.future_installments.amount) + 76407).toBe(toCents(card.used_limit));
  });
  it("null (não sei) continua null; campo ausente (resposta antiga) continua ausente: nunca vira 0", async () => {
    apiClient.get.mockResolvedValueOnce({ data: { ...structuredClone(exemplo), future_installments: null } });
    expect((await getCreditCard(7, "org-1")).future_installments).toBeNull();
    const { future_installments, ...semCampo } = structuredClone(exemplo);
    apiClient.get.mockResolvedValueOnce({ data: semCampo });
    expect((await getCreditCard(7, "org-1")).future_installments).toBeUndefined();
  });
  it("chamada antiga igual: mesma rota e parâmetros", async () => {
    apiClient.get.mockResolvedValueOnce({ data: structuredClone(exemplo) });
    await getCreditCard(7, "org-1");
    expect(apiClient.get).toHaveBeenCalledWith("/credit-cards/7", { params: { organization_id: "org-1" } });
  });
});

describe("months até 24", () => {
  it("future-commitments e histórico mandam 24 como está (o servidor aceita até 24)", async () => {
    apiClient.get.mockResolvedValue({ data: { ...structuredClone(futuros), monthly_data: [] } });
    const { getInvoiceHistory } = await import("../creditCards");
    await getFutureCommitments(7, "org-1", 24);
    expect(apiClient.get).toHaveBeenLastCalledWith("/credit-cards/7/future-commitments", { params: { organization_id: "org-1", months: 24 } });
    await getInvoiceHistory(7, "org-1", 24);
    expect(apiClient.get.mock.calls.at(-1)[1].params.months).toBe(24);
  });
});
