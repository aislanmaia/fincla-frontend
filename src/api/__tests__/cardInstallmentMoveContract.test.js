/**
 * O contrato de mover parcela (`move-invoice`) com `scope` (BE-6), preso ao exemplo do backend.
 *
 * `card_installment_move.example.json` é cópia byte a byte de `fincla-api/docs/contracts/card_installment_move.example.json`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import apiClient from "../client";
import exemplo from "../__fixtures__/card_installment_move.example.json";
import { moveInstallmentToInvoice } from "../creditCards";

vi.mock("../client", () => ({ default: { patch: vi.fn() } }));
beforeEach(() => apiClient.patch.mockReset());

const PATH = "/credit-cards/12/installments/4521/move-invoice";
const ORG = { params: { organization_id: "org-1" } };

describe("move-invoice com scope", () => {
  it("'Só esta': manda scope single como no exemplo", async () => {
    apiClient.patch.mockResolvedValueOnce({ data: exemplo.response });
    const r = await moveInstallmentToInvoice(12, 4521, "org-1", exemplo.request_single);
    expect(apiClient.patch).toHaveBeenCalledWith(PATH, exemplo.request_single, ORG);
    expect(r).toEqual(exemplo.response);
  });
  it("'Esta e as próximas': manda scope following", async () => {
    apiClient.patch.mockResolvedValueOnce({ data: exemplo.response });
    await moveInstallmentToInvoice(12, 4521, "org-1", exemplo.request_following);
    expect(apiClient.patch.mock.calls[0][1]).toEqual({ target_year: 2027, target_month: 2, scope: "following" });
  });
  it("sem scope (chamada antiga): o corpo não ganha campo e o servidor move a compra inteira", async () => {
    apiClient.patch.mockResolvedValueOnce({ data: exemplo.response });
    await moveInstallmentToInvoice(12, 4521, "org-1", exemplo.request_whole_purchase);
    expect(apiClient.patch.mock.calls[0][1]).toEqual({ target_year: 2026, target_month: 12 });
    expect("scope" in apiClient.patch.mock.calls[0][1]).toBe(false);
  });
  it("Desfazer de 'Só esta' = mover de volta com o mesmo scope (o pedido inverso é o mesmo formato)", async () => {
    apiClient.patch.mockResolvedValue({ data: exemplo.response });
    await moveInstallmentToInvoice(12, 4521, "org-1", exemplo.request_single);
    await moveInstallmentToInvoice(12, 4521, "org-1", { target_year: 2026, target_month: 11, scope: "single" });
    expect(apiClient.patch.mock.calls.map((c) => c[1].scope)).toEqual(["single", "single"]);
  });
  it("scope desconhecido: o 422 do servidor sobe como erro (nada é engolido)", async () => {
    const boom = { response: { status: 422, data: { detail: [Object.fromEntries(exemplo.error_422_unknown_scope_fields.map((k) => [k, null]))] } } };
    apiClient.patch.mockRejectedValueOnce(boom);
    await expect(moveInstallmentToInvoice(12, 4521, "org-1", { target_year: 2026, target_month: 12, scope: "all" })).rejects.toBe(boom);
  });
});
