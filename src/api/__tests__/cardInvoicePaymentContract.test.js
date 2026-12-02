/**
 * O contrato de "Marcar como paga" com conta (BE-8), preso ao exemplo do backend.
 *
 * `card_invoice_payment.example.json` é cópia byte a byte de `fincla-api/docs/contracts/card_invoice_payment.example.json`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import apiClient from "../client";
import exemplo from "../__fixtures__/card_invoice_payment.example.json";
import { markInvoicePaid, unmarkInvoicePaid } from "../creditCards";
import { markPaidForm } from "../../ui/features/cards/model/markPaid.js";

vi.mock("../client", () => ({ default: { patch: vi.fn() } }));
beforeEach(() => apiClient.patch.mockReset());

const PATH = "/credit-cards/12/invoices/2026/10/mark-paid";
const ORG = { params: { organization_id: "org-1" } };

describe("mark-paid com data e conta", () => {
  it("manda {paid_date, account_id} exatamente como o exemplo e devolve a conta que pagou", async () => {
    apiClient.patch.mockResolvedValueOnce({ data: exemplo.response });
    const r = await markInvoicePaid(12, 2026, 10, "org-1", exemplo.request.paid_date, exemplo.request.account_id);
    expect(apiClient.patch).toHaveBeenCalledWith(PATH, exemplo.request, ORG);
    expect(r).toEqual(exemplo.response);
    expect(r.paid_account_id).toBe(exemplo.request.account_id);
  });
  it("o corpo de markPaidForm (N37) é o mesmo formato do pedido do exemplo", () => {
    const f = markPaidForm({
      card: { id: 12, description: "Loja", currency: "BRL", account_id: exemplo.request.account_id },
      invoice: { year: 2026, month: 10, status: "closed", isOverdue: false, dueDate: "2026-11-07", totalCents: 10000, currency: "BRL" },
      accounts: [{ id: exemplo.request.account_id, currency: "BRL" }], today: "2026-11-10",
    });
    expect(f.request).toEqual(exemplo.request);
  });
  it("sem conta: só a data, como antes; sem nada: corpo vazio (chamada antiga igual)", async () => {
    apiClient.patch.mockResolvedValue({ data: exemplo.response });
    await markInvoicePaid(12, 2026, 10, "org-1", "2026-11-10");
    expect(apiClient.patch).toHaveBeenLastCalledWith(PATH, { paid_date: "2026-11-10" }, ORG);
    await markInvoicePaid(12, 2026, 10, "org-1");
    expect(apiClient.patch).toHaveBeenLastCalledWith(PATH, {}, ORG);
  });
  it("só a conta, sem data: manda só account_id", async () => {
    apiClient.patch.mockResolvedValueOnce({ data: exemplo.response });
    await markInvoicePaid(12, 2026, 10, "org-1", undefined, "acc-1");
    expect(apiClient.patch).toHaveBeenCalledWith(PATH, { account_id: "acc-1" }, ORG);
  });
  it("422 de conta em outra moeda sobe como erro, com o código que a tela lê", async () => {
    const boom = { response: { status: 422, data: exemplo.error_422 } };
    apiClient.patch.mockRejectedValueOnce(boom);
    await expect(markInvoicePaid(12, 2026, 10, "org-1", "2026-11-10", "acc-usd")).rejects.toBe(boom);
    expect(boom.response.data.detail.error).toBe("INVOICE_PAYMENT_ACCOUNT_INVALID");
  });
});

describe("unmark-paid (Desfazer)", () => {
  it("devolve a fatura sem data nem conta de pagamento (null, nunca vazio)", async () => {
    apiClient.patch.mockResolvedValueOnce({ data: exemplo.unmark_response });
    const r = await unmarkInvoicePaid(12, 2026, 10, "org-1");
    expect(apiClient.patch).toHaveBeenCalledWith("/credit-cards/12/invoices/2026/10/unmark-paid", {}, ORG);
    expect(r).toMatchObject({ status: "closed", paid_date: null, paid_account_id: null });
  });
});
