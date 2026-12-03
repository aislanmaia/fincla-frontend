// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { clearRequestMemory } from "../../../cards/model/hooks/requestKey.js";
import { installHttp, ok, fail, hold } from "../../../cards/model/hooks/__tests__/httpDouble.js";
import { toInvoice } from "../../../cards/model/invoiceStatus.js";
import { CardActionsHost } from "../CardActionsHost.jsx";
import { useCardActions } from "../useCardActions.js";

/** As 5 situações de carregamento (§5): a janela abre na hora, não afirma nada que ainda não chegou e não age antes da hora. */
const money = (amount) => ({ amount: Number(amount).toFixed(2), currency: "BRL" });
const CARD = { id: 12, description: "Principal", brand: "Visa", last4: "4821", currency: "BRL", account_id: "acc-1", closing_day: 30, due_day: 7 };
const TX = {
  id: 11, description: "Notebook Dell", value: money(4899), series_id: "ser-1", invoice: { year: 2026, month: 11 },
  installment_info: [{ installment_number: 3, total_installments: 10, due_date: "2026-12-07", amount: money(489.9), purchase_date: "2026-09-05" }],
};
const TODAY = "2026-11-27";
const INVOICE = toInvoice({ year: 2026, month: 11, status: "open", is_overdue: true, days_overdue: 10, closing_date: "2026-11-10", due_date: "2026-11-17", total_amount: "315.76", items_count: 4 }, "BRL", { today: TODAY });
const hist = (month, status, total, extra = {}) => ({ year: 2026, month, month_name: "x", total_amount: money(total), status, due_date: `2026-${String(month + 1).padStart(2, "0")}-07`, is_overdue: false, items_count: 3, invoice_id: 70 + month, ...extra });
const HISTORY = () => ok({ monthly_data: [hist(10, "paid", 1164.3, { paid_date: "2026-11-07", paid_account_id: "acc-1" }), hist(11, "open", 1638.25)] });
const FUTURE = () => ok({ monthly_breakdown: [], by_invoice: [
  { invoice: { year: 2026, month: 11 }, status: "open", projected_total: money(1638.25), installments: [{ transaction_id: 11, series_id: "ser-1", amount: money(489.9), installment_number: 3, total_installments: 10, due_date: "2026-12-07", paid_installment_numbers: [] }] },
  { invoice: { year: 2026, month: 12 }, status: "forecast", projected_total: money(1201.17), installments: [] }], remaining_balance: { complete: true, series: [{ series_id: "ser-1", remaining_installments: 7, remaining_amount: money(3429.3), last_due_date: "2027-07-07" }] } });
const ACCOUNTS = () => ok([{ id: "acc-1", name: "Itaú", currency: "BRL", is_active: true, initial_date: "2026-01-01" }]);
const base = { future: FUTURE, history: HISTORY, accounts: ACCOUNTS };
const routes = (o = {}) => { const r = { ...base, ...o }; return [
  { match: /future-commitments$/, reply: r.future }, { match: /\/invoices\/history$/, reply: r.history }, { match: /^\/accounts$/, reply: r.accounts },
  { match: /^\/tags\/catalog$/, reply: () => ok({ categories: [] }) }]; };
let http;
beforeEach(() => clearRequestMemory());
afterEach(() => { cleanup(); http?.uninstall(); });

function Trigger({ name }) {
  const a = useCardActions();
  const go = { painel: () => a.openPurchase({ card: CARD, transaction: TX }), pagar: () => a.openMarkPaid({ card: CARD, invoice: INVOICE }), mover: () => a.openMoveInstallment({ card: CARD, rows: [TX] }), excluir: () => a.openDeletePurchase({ card: CARD, transaction: TX }) };
  return <button type="button" onClick={go[name]}>abrir</button>;
}
async function open(name, r, extra = {}) {
  http = installHttp(routes(r));
  const deleteTransactions = vi.fn(async () => ({ trashIds: [1] }));
  render(<CardActionsHost organizationId="o1" today={TODAY} deleteTransactions={deleteTransactions} restore={vi.fn()} reload={[]} {...extra}><Trigger name={name} /></CardActionsHost>);
  await userEvent.setup().click(screen.getByRole("button", { name: "abrir" }));
  return { deleteTransactions };
}

describe("estados de carregamento (§5)", () => {
  it("1. painel com as parcelas ainda chegando: abre na hora e não afirma pagas e o valor que falta fica como ausente (—)", async () => {
    const gate = hold();
    await open("painel", { future: gate.reply });
    expect(await screen.findByRole("dialog", { name: "Notebook Dell" })).toBeInTheDocument();
    const summary = screen.getByTestId("purchase-summary");
    expect(summary.textContent).not.toMatch(/paga/);
    expect(summary.textContent).toContain("(—)");
    gate.release(FUTURE());
    await waitFor(() => expect(screen.getByTestId("purchase-summary").textContent).not.toContain("(—)"));
  });

  it("2. painel com a leitura das parcelas falhando: continua editável e não inventa pagas nem valor", async () => {
    await open("painel", { future: () => fail(500) });
    expect(await screen.findByRole("dialog", { name: "Notebook Dell" })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByTestId("purchase-summary").textContent).not.toMatch(/paga/);
    expect(screen.getByTestId("purchase-summary").textContent).toContain("(—)");
    expect(screen.getByRole("button", { name: "Salvar" })).toBeEnabled();
  });

  it("3. mover com o histórico chegando: sem prévia e sem 'Mover parcela' até chegar", async () => {
    const gate = hold();
    await open("mover", { history: gate.reply });
    expect(await screen.findByRole("dialog", { name: "Mover Notebook Dell para outra fatura" })).toBeInTheDocument();
    expect(screen.queryAllByTestId("move-preview-row")).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Mover parcela" })).toBeDisabled();
    gate.release(HISTORY());
  });

  it("4. pagar com as contas chegando: não deixa confirmar antes de saber a conta", async () => {
    const gate = hold();
    await open("pagar", { accounts: gate.reply });
    expect(await screen.findByRole("dialog", { name: "Marcar fatura de novembro como paga" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Marcar como paga" })).toBeDisabled();
    gate.release(ACCOUNTS());
    await waitFor(() => expect(screen.getByRole("button", { name: "Marcar como paga" })).toBeEnabled());
  });

  it("5. excluir com o histórico chegando: nada é apagado nem perguntado até saber se há fatura paga", async () => {
    const gate = hold();
    const { deleteTransactions } = await open("excluir", { history: gate.reply });
    await new Promise((r) => setTimeout(r, 50));
    expect(deleteTransactions).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    gate.release(HISTORY());
    await waitFor(() => expect(deleteTransactions).toHaveBeenCalledWith({ ids: [11] }));
  });
});
