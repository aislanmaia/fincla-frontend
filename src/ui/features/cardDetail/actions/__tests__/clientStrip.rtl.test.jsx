// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { clearRequestMemory } from "../../../cards/model/hooks/requestKey.js";
import { installHttp, ok } from "../../../cards/model/hooks/__tests__/httpDouble.js";
import { toInvoice } from "../../../cards/model/invoiceStatus.js";
import { ClientViewContext } from "../../../clientView/clientViewContext.js";
import { CardActionsHost } from "../CardActionsHost.jsx";
import { useCardActions } from "../useCardActions.js";

/** R11: toda janela e folha de cartão que escreve mostra a faixa de identificação do cliente (consultor dentro da conta dele). */
const CLIENT_VIEW = {
  isClientView: true, status: "ready", scopeKey: "org-camila", organizationId: "org-camila", organization: null, role: "consultant",
  clientOrganizationId: "org-camila", clientName: "Camila Rocha", clientFirstName: "Camila", origin: "portfolio", notice: null,
  dismissNotice() {}, enterClient() {}, leaveClient() {}, retry() {},
};
const money = (amount) => ({ amount: Number(amount).toFixed(2), currency: "BRL" });
const CARD = { id: 12, description: "Principal", brand: "Visa", last4: "4821", currency: "BRL", account_id: "acc-1", closing_day: 30, due_day: 7 };
const TX = {
  id: 11, description: "Notebook Dell", value: money(4899), series_id: "ser-1", invoice: { year: 2026, month: 11 },
  installment_info: [{ installment_number: 3, total_installments: 10, due_date: "2026-12-07", amount: money(489.9), purchase_date: "2026-09-05" }],
};
const TODAY = "2026-11-27";
const INVOICE = toInvoice({ year: 2026, month: 11, status: "open", is_overdue: false, days_overdue: 0, closing_date: "2026-11-10", due_date: "2026-12-02", total_amount: "1165.18", items_count: 4 }, "BRL", { today: TODAY });
const hist = (month, status, total, extra = {}) => ({ year: 2026, month, month_name: "x", total_amount: money(total), status, due_date: `2026-${String(month + 1).padStart(2, "0")}-07`, is_overdue: false, items_count: 3, invoice_id: 70 + month, ...extra });
const ROUTES = [
  { match: /^\/accounts$/, reply: () => ok([{ id: "acc-1", name: "Itaú", currency: "BRL", is_active: true, initial_date: "2026-01-01" }]) },
  { match: /^\/tags\/catalog$/, reply: () => ok({ categories: [] }) },
  { match: /\/invoices\/history$/, reply: () => ok({ monthly_data: [hist(10, "paid", 1164.3, { paid_date: "2026-11-07", paid_account_id: "acc-1" }), hist(11, "open", 1638.25)] }) },
  { match: /future-commitments$/, reply: () => ok({ monthly_breakdown: [], by_invoice: [{ invoice: { year: 2026, month: 11 }, status: "open", projected_total: money(1638.25), installments: [{ transaction_id: 11, series_id: "ser-1", amount: money(489.9), installment_number: 3, total_installments: 10, due_date: "2026-12-07", paid_installment_numbers: [2] }] }], remaining_balance: { complete: true, series: [] } }) },
];
let http;
beforeEach(() => clearRequestMemory());
afterEach(() => { cleanup(); http?.uninstall(); });

function Trigger({ name }) {
  const a = useCardActions();
  const open = { painel: () => a.openPurchase({ card: CARD, transaction: TX }), paga: () => a.openMarkPaid({ card: CARD, invoice: INVOICE }), mover: () => a.openMoveInstallment({ card: CARD, rows: [TX] }), excluir: () => a.openDeletePurchase({ card: CARD, transaction: TX }), conferir: () => a.openReconcile({ card: CARD, invoice: INVOICE }) };
  return <button type="button" onClick={open[name]}>abrir</button>;
}
async function show(name, isMobile) {
  http = installHttp(ROUTES);
  render(<ClientViewContext.Provider value={CLIENT_VIEW}><CardActionsHost organizationId="org-camila" today={TODAY} isMobile={isMobile} canReconcile deleteTransactions={vi.fn()} restore={vi.fn()}><Trigger name={name} /></CardActionsHost></ClientViewContext.Provider>);
  await userEvent.setup().click(screen.getByRole("button", { name: "abrir" }));
}

describe.each([["computador", false], ["celular", true]])("faixa do cliente (R11), %s", (_label, isMobile) => {
  it.each([["painel"], ["paga"], ["mover"], ["excluir"], ["conferir"]])("%s mostra a faixa do cliente", async (name) => {
    await show(name, isMobile);
    expect(await screen.findByTestId("client-account-strip")).toHaveTextContent(/Camila/);
  });
});
