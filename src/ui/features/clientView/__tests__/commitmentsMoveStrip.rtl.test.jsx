/** @vitest-environment jsdom */
import React from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

import { ClientViewContext } from "../clientViewContext.js";

// R11 surface id: card-commitments-move (the move dialog of the commitments page, opened for a client).
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn(), useParams: () => ({ cardId: "public-card" }) }));
import { CardCommitmentsPage } from "../../../pages/CardCommitmentsPage.jsx";

const CLIENT_ORG = "22222222-2222-4222-8222-222222222222";
const money = (amount) => ({ amount, currency: "BRL" });
const CLIENT_VIEW = {
  isClientView: true, status: "ready", scopeKey: CLIENT_ORG, organizationId: CLIENT_ORG, organization: null, role: "consultant",
  clientOrganizationId: CLIENT_ORG, clientName: "Camila Duarte", clientFirstName: "Camila", origin: "portfolio", notice: null,
  dismissNotice() {}, enterClient() {}, leaveClient() {}, retry() {},
};
const moves = [];
const server = setupServer(
  http.get("*/v1/credit-cards", () => HttpResponse.json([{ id: 7, public_id: "public-card", description: "Azul", brand: "Visa", last4: "7112", currency: "BRL", credit_limit: money("1000") }])),
  http.get("*/v1/credit-cards/7/future-commitments", () => HttpResponse.json({
    card_id: 7, card_name: "Azul", card_last4: "7112", summary: { total_committed: money("999") },
    remaining_balance: { complete: true, gross_amount: money("350"), linked_refunds_amount: money("50"), net_amount: money("300"), series: [
      { series_id: "a", description: "Notebook", category_name: "Tecnologia", remaining_installments: 14, remaining_amount: money("350"), linked_refunds_amount: money("50"), last_due_date: "2027-12-10", next_amount: money("100") },
    ] },
    monthly_breakdown: [
      { year: 2026, month: 10, month_name: "outubro", total_amount: money("100"), installments: [
        { transaction_id: 11, series_id: "a", description: "Notebook", amount: money("100"), installment_number: 2, total_installments: 3, due_date: "2026-10-10", purchase_date: "2026-09-10", category_name: "Tecnologia", category_id: "tech" },
      ], recurrences: [] },
      { year: 2026, month: 11, month_name: "novembro", total_amount: money("0"), installments: [], recurrences: [] },
    ], ending_soon: [], insights: [],
  })),
  http.get("*/v1/credit-cards/7/invoices/history", () => HttpResponse.json({ monthly_data: [] })),
  http.get("*/v1/tags/catalog", () => HttpResponse.json({ categories: [] })),
  http.get("*/v1/recurring-series", () => HttpResponse.json({ series: [], summary: {} })),
  http.patch("*/v1/credit-cards/7/installments/11/move-invoice", async ({ request }) => {
    moves.push(request.url);
    return HttpResponse.json({ success: true, message: "ok" });
  }),
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 9, 6, 12)); });
afterEach(() => { cleanup(); moves.length = 0; vi.useRealTimers(); });

describe("card commitments: the move dialog in a client's panel", () => {
  it("says whose account it changes, and moves the installment inside it", async () => {
    const user = userEvent.setup();
    render(<ClientViewContext.Provider value={CLIENT_VIEW}><CardCommitmentsPage organizationId={CLIENT_ORG} /></ClientViewContext.Provider>);
    await user.click(await screen.findByRole("button", { name: /Mover Notebook/i }));
    const dialog = screen.getByRole("dialog", { name: "Mover Notebook" });
    expect(within(dialog).getByTestId("client-account-strip")).toHaveTextContent("Alterando a conta de Camila Duarte");
    await user.selectOptions(within(dialog).getByLabelText("Fatura de destino"), "2026-11");
    await user.click(within(dialog).getByRole("button", { name: /Confirmar mudança/i }));
    await waitFor(() => expect(moves).toHaveLength(1));
    expect(moves[0]).toContain(CLIENT_ORG);
  });

  it("outside a client's panel the same dialog has no strip", async () => {
    const user = userEvent.setup();
    render(<CardCommitmentsPage organizationId={CLIENT_ORG} />);
    await user.click(await screen.findByRole("button", { name: /Mover Notebook/i }));
    expect(screen.getByRole("dialog", { name: "Mover Notebook" })).toBeInTheDocument();
    expect(screen.queryByTestId("client-account-strip")).toBeNull();
  });
});
