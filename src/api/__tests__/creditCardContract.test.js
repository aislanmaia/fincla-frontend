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
import { getCreditCard, listCreditCards, getFutureCommitments, getCardCounts, updateCreditCard, deleteCreditCard } from "../creditCards";
import { futureInstallmentsCents } from "../../ui/features/cards/model/limit.js";
import { toCents } from "../../ui/features/cards/model/format.js";

vi.mock("../client", () => ({ default: { get: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
beforeEach(() => { apiClient.get.mockReset(); apiClient.patch.mockReset(); apiClient.delete.mockReset(); });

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

describe("arquivar cartão (BE-12)", () => {
  it("archived_at chega como o servidor mandou: null = ativo; ISO = arquivado; ausente = resposta antiga (undefined)", async () => {
    apiClient.get.mockResolvedValueOnce({ data: structuredClone(exemplo) });
    expect((await getCreditCard(7, "org-1")).archived_at).toBeNull();
    apiClient.get.mockResolvedValueOnce({ data: { ...structuredClone(exemplo), archived_at: "2026-11-30T12:00:00Z" } });
    expect((await getCreditCard(7, "org-1")).archived_at).toBe("2026-11-30T12:00:00Z");
    const { archived_at, ...old } = structuredClone(exemplo);
    apiClient.get.mockResolvedValueOnce({ data: old });
    expect((await getCreditCard(7, "org-1")).archived_at).toBeUndefined();
  });
  it("listCreditCards: sem includeArchived o pedido é o de sempre; com ele leva include_archived=true", async () => {
    apiClient.get.mockResolvedValue({ data: [structuredClone(exemplo)] });
    await listCreditCards("org-1");
    expect(apiClient.get).toHaveBeenLastCalledWith("/credit-cards", { params: { organization_id: "org-1" } });
    await listCreditCards("org-1", { includeArchived: true });
    expect(apiClient.get).toHaveBeenLastCalledWith("/credit-cards", { params: { organization_id: "org-1", include_archived: true } });
  });
  it("getCardCounts: as duas contagens, lidas como vieram (0 é 0)", async () => {
    apiClient.get.mockResolvedValueOnce({ data: { invoices_count: 14, purchases_count: 212 } });
    expect(await getCardCounts(7, "org-1")).toEqual({ invoices_count: 14, purchases_count: 212 });
    expect(apiClient.get).toHaveBeenLastCalledWith("/credit-cards/7/counts", { params: { organization_id: "org-1" } });
    apiClient.get.mockResolvedValueOnce({ data: { invoices_count: 0, purchases_count: 0 } });
    expect(await getCardCounts(7, "org-1")).toEqual({ invoices_count: 0, purchases_count: 0 });
  });
  it("updateCreditCard {archived} vai no corpo; a organização vai na query", async () => {
    apiClient.patch.mockResolvedValue({ data: { ...structuredClone(exemplo), archived_at: "2026-11-30T12:00:00Z" } });
    const card = await updateCreditCard(7, { organization_id: "org-1", archived: true });
    expect(apiClient.patch).toHaveBeenLastCalledWith("/credit-cards/7", { archived: true }, { params: { organization_id: "org-1" } });
    expect(card.archived_at).toBe("2026-11-30T12:00:00Z");
    await updateCreditCard(7, { organization_id: "org-1", archived: false });
    expect(apiClient.patch).toHaveBeenLastCalledWith("/credit-cards/7", { archived: false }, { params: { organization_id: "org-1" } });
  });
  it("excluir: só o DELETE", async () => {
    apiClient.delete.mockResolvedValue({ data: null });
    await deleteCreditCard(7, "org-1");
    expect(apiClient.delete).toHaveBeenCalledWith("/credit-cards/7", { params: { organization_id: "org-1" } });
  });
});
