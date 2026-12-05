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
const CARD2 = { ...CARD, id: 13, description: "Loja", last4: "7710" };
const TX2 = { ...TX, id: 31, series_id: "ser-2", description: "Geladeira" };
const AVISTA = { id: 21, description: "Mercado", value: money(120), series_id: null, invoice: { year: 2026, month: 11 }, installment_info: [] };
const TODAY = "2026-11-27";
const INVOICE = toInvoice({ year: 2026, month: 11, status: "open", is_overdue: true, days_overdue: 10, closing_date: "2026-11-10", due_date: "2026-11-17", total_amount: "315.76", items_count: 4 }, "BRL", { today: TODAY });
const hist = (month, status, total, extra = {}) => ({ year: 2026, month, month_name: "x", total_amount: money(total), status, due_date: `2026-${String(month + 1).padStart(2, "0")}-07`, is_overdue: false, items_count: 3, invoice_id: 70 + month, ...extra });
const HISTORY = () => ok({ monthly_data: [hist(10, "open", 1164.3), hist(11, "open", 1638.25)] });
const FUTURE = () => ok({ monthly_breakdown: [], by_invoice: [
  { invoice: { year: 2026, month: 11 }, status: "open", projected_total: money(1638.25), installments: [{ transaction_id: 11, series_id: "ser-1", amount: money(489.9), installment_number: 3, total_installments: 10, due_date: "2026-12-07", paid_installment_numbers: [] }] },
  { invoice: { year: 2026, month: 12 }, status: "forecast", projected_total: money(1201.17), installments: [] }], remaining_balance: { complete: true, series: [{ series_id: "ser-1", remaining_installments: 8, remaining_amount: money(3919.2), last_due_date: "2027-07-07" }] } });
const ACCOUNTS = () => ok([{ id: "acc-1", name: "Itaú", currency: "BRL", is_active: true, initial_date: "2026-01-01" }]);
const base = { future: FUTURE, history: HISTORY, accounts: ACCOUNTS };
const routes = (o = {}) => { const r = { ...base, ...o }; return [
  { match: /future-commitments$/, reply: r.future }, { match: /\/invoices\/history$/, reply: r.history }, { match: /\/invoices\/current$/, reply: () => ({ status: 200, data: null }) }, { match: /^\/accounts$/, reply: r.accounts },
  { match: /^\/tags\/catalog$/, reply: () => ok({ categories: [] }) }]; };
let http;
beforeEach(() => clearRequestMemory());
afterEach(() => { cleanup(); http?.uninstall(); });

function CloseButton() { const a = useCardActions(); return <button type="button" onClick={() => a.close()}>fechar-tudo</button>; }
function Trigger({ name }) {
  const a = useCardActions();
  const go = { painel: () => a.openPurchase({ card: CARD, transaction: TX }), pagar: () => a.openMarkPaid({ card: CARD, invoice: INVOICE }), mover: () => a.openMoveInstallment({ card: CARD, rows: [TX] }), excluir: () => a.openDeletePurchase({ card: CARD, transaction: AVISTA }), painel2: () => a.openPurchase({ card: CARD2, transaction: TX2 }) };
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
  const summary = () => screen.getByTestId("purchase-summary");
  const SERIES2 = { remaining_balance: { complete: true, series: [{ series_id: "ser-2", remaining_installments: 7, remaining_amount: money(100), last_due_date: "2027-07-07" }] } };

  it("(1) 1ª visita do painel: abre na hora, esqueleto no valor e nas pagas, nenhum número inventado; chegou, troca", async () => {
    const gate = hold();
    await open("painel", { future: gate.reply });
    expect(await screen.findByRole("dialog", { name: "Notebook Dell" })).toBeInTheDocument();
    expect(screen.getAllByTestId("purchase-skeleton").length).toBeGreaterThanOrEqual(2);
    expect(summary().textContent).not.toMatch(/\d+ pagas|R\$|—/);
    gate.release(FUTURE());
    await waitFor(() => expect(screen.queryAllByTestId("purchase-skeleton")).toHaveLength(0));
    expect(summary()).toHaveTextContent("0 pagas");
    expect(summary()).toHaveTextContent("R$ 3.429,30");
  });

  it("(2) revisita (dado em memória): mostra o anterior na hora, sem esqueleto, e atualiza no lugar", async () => {
    http = installHttp(routes());
    render(<CardActionsHost organizationId="o1" today={TODAY} reload={[]}><Trigger name="painel" /><CloseButton /></CardActionsHost>);
    const user = userEvent.setup();
    await user.click(screen.getAllByRole("button", { name: "abrir" })[0]);
    await waitFor(() => expect(summary()).toHaveTextContent("R$ 3.429,30"));
    await user.click(screen.getByRole("button", { name: "fechar-tudo" }));
    http.uninstall();
    const gate = hold();
    http = installHttp(routes({ future: gate.reply }));
    await user.click(screen.getAllByRole("button", { name: "abrir" })[0]);
    expect(await screen.findByTestId("purchase-summary")).toHaveTextContent("R$ 3.429,30");
    expect(screen.queryAllByTestId("purchase-skeleton")).toHaveLength(0);
    gate.release(FUTURE());
  });

  it("(4) outro cartão: esqueleto de novo, e o número do cartão anterior não aparece", async () => {
    http = installHttp(routes());
    render(<CardActionsHost organizationId="o1" today={TODAY} reload={[]}><Trigger name="painel" /><Trigger name="painel2" /></CardActionsHost>);
    const user = userEvent.setup();
    await user.click(screen.getAllByRole("button", { name: "abrir" })[0]);
    await waitFor(() => expect(summary()).toHaveTextContent("R$ 3.429,30"));
    http.uninstall();
    const gate = hold();
    http = installHttp(routes({ future: gate.reply }));
    await user.click(screen.getAllByRole("button", { name: "abrir" })[1]);
    await screen.findByRole("dialog", { name: "Geladeira" });
    expect(screen.getAllByTestId("purchase-skeleton").length).toBeGreaterThanOrEqual(2);
    expect(summary().textContent).not.toMatch(/R\$|\d+ pagas/);
    gate.release(ok({ monthly_breakdown: [], by_invoice: [], ...SERIES2 }));
  });

  it("erro na leitura das parcelas: frase da §5 com 'Tentar de novo'; a edição continua", async () => {
    await open("painel", { future: () => fail(500) });
    expect(await screen.findByText("Não foi possível abrir o lançamento original.")).toBeInTheDocument();
    expect(summary().textContent).not.toMatch(/pagas|R\$|—/);
    expect(screen.getByRole("button", { name: "Salvar" })).toBeEnabled();
  });
});

describe("outros blocos com carga lenta (mover, pagar, excluir)", () => {
  it("mover com o histórico chegando: sem prévia e sem 'Mover parcela' até chegar", async () => {
    const gate = hold();
    await open("mover", { history: gate.reply });
    expect(await screen.findByRole("dialog", { name: "Mover Notebook Dell para outra fatura" })).toBeInTheDocument();
    expect(screen.queryAllByTestId("move-preview-row")).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Mover parcela" })).toBeDisabled();
    gate.release(HISTORY());
  });

  it("pagar com as contas chegando: não deixa confirmar antes de saber a conta", async () => {
    const gate = hold();
    await open("pagar", { accounts: gate.reply });
    expect(await screen.findByRole("dialog", { name: "Marcar fatura de novembro como paga" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Marcar como paga" })).toBeDisabled();
    gate.release(ACCOUNTS());
    await waitFor(() => expect(screen.getByRole("button", { name: "Marcar como paga" })).toBeEnabled());
  });

  it("excluir com o histórico chegando: nada é apagado nem perguntado até saber se há fatura paga", async () => {
    const gate = hold();
    const { deleteTransactions } = await open("excluir", { history: gate.reply });
    await new Promise((r) => setTimeout(r, 50));
    expect(deleteTransactions).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    gate.release(HISTORY());
    await waitFor(() => expect(deleteTransactions).toHaveBeenCalledWith({ ids: [21] }));
  });
});
