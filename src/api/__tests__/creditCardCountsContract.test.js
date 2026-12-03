/**
 * O contrato de `GET /credit-cards/{id}/counts` (BE-12), preso ao exemplo do backend.
 * `credit_card_counts.example.json` é cópia byte a byte de `fincla-api/docs/contracts/credit_card_counts.example.json`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import apiClient from "../client";
import exemplo from "../__fixtures__/credit_card_counts.example.json";
import { getCardCounts } from "../creditCards";

vi.mock("../client", () => ({ default: { get: vi.fn() } }));
beforeEach(() => apiClient.get.mockReset());

describe("getCardCounts × exemplo do contrato", () => {
  it("devolve as duas contagens, inteiras, sem renomear nem somar", async () => {
    apiClient.get.mockResolvedValueOnce({ data: structuredClone(exemplo) });
    const counts = await getCardCounts(7, "org-1");
    expect(counts).toEqual({ invoices_count: 14, purchases_count: 212 });
    expect(Object.keys(exemplo).sort()).toEqual(["invoices_count", "purchases_count"]);
    expect(apiClient.get).toHaveBeenCalledWith("/credit-cards/7/counts", { params: { organization_id: "org-1" } });
  });
});
