/**
 * O lançamento de cartão com a fatura (`TransactionResponse.invoice`, BE-10), preso ao exemplo do backend.
 *
 * `card_transaction.example.json` é cópia byte a byte de `fincla-api/docs/contracts/card_transaction.example.json`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import apiClient from "../client";
import exemplo from "../__fixtures__/card_transaction.example.json";
import { getTransaction, listTransactions } from "../transactions";

vi.mock("../client", () => ({ default: { get: vi.fn() } }));
beforeEach(() => apiClient.get.mockReset());

describe("lançamento de cartão", () => {
  it("getTransaction entrega a fatura {id, year, month} que o backend disse, sem mexer", async () => {
    apiClient.get.mockResolvedValueOnce({ data: exemplo });
    const t = await getTransaction(4821, "org-1");
    expect(t.invoice).toEqual({ id: 77, year: 2026, month: 1 });
    expect(t.credit_card_id).toBe(12);
  });
  it("listTransactions preserva a fatura de cada linha e a moeda da linha", async () => {
    apiClient.get.mockResolvedValueOnce({ data: { data: [exemplo, { ...exemplo, id: 4822, invoice: null }], total: 2, page: 1, limit: 10 } });
    const r = await listTransactions({ organization_id: "org-1" });
    expect(r.data.map((t) => t.invoice)).toEqual([{ id: 77, year: 2026, month: 1 }, null]);
    expect(r.data[0].value_currency).toBe("BRL");
  });
  it("o que a tela deriva continua certo: valor da linha, parcela (data da compra) e estornos", async () => {
    apiClient.get.mockResolvedValueOnce({ data: exemplo });
    const t = await getTransaction(4821, "org-1");
    expect(t.value).toBe(300);
    expect(t.installment_info[0]).toMatchObject({ installment_number: 1, total_installments: 3, amount: 100, purchase_date: "2025-12-18" });
    expect(t.refunds_summary.total_value).toBe(50);
  });
});
