// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { clearRequestMemory } from "../../../cards/model/hooks/requestKey.js";
import { installHttp, ok } from "../../../cards/model/hooks/__tests__/httpDouble.js";
import { CardActionsHost } from "../CardActionsHost.jsx";
import { useCardActions } from "../useCardActions.js";

const money = (amount, currency = "BRL") => ({ amount: Number(amount).toFixed(2), currency });
const CARD = { id: 12, description: "Principal", brand: "Visa", last4: "4821", currency: "BRL", account_id: "acc-1", closing_day: 30, due_day: 7 };
const TX = {
  id: 11, description: "Notebook Dell", value: money(4899), series_id: "ser-1", invoice: { year: 2026, month: 11 },
  installment_info: [{ installment_number: 3, total_installments: 10, due_date: "2026-12-07", amount: money(489.9), purchase_date: "2026-09-05" }],
};
const hist = (month, status, total, extra = {}) => ({ year: 2026, month, month_name: "x", total_amount: money(total), status, due_date: `2026-${String(month + 1).padStart(2, "0")}-07`, is_overdue: false, items_count: 3, invoice_id: 70 + month, ...extra });
const routes = ({ paid = [1, 2], history } = {}) => [
  { match: /\/invoices\/history$/, reply: () => ok({ monthly_data: history ?? [hist(9, "paid", 900, { paid_date: "2026-10-07", paid_account_id: "acc-1" }), hist(10, "paid", 1164.3, { paid_date: "2026-11-07", paid_account_id: "acc-1", reconciled: true }), hist(11, "open", 1638.25)] }) },
  { match: /future-commitments$/, reply: () => ok({ monthly_breakdown: [], by_invoice: [{ invoice: { year: 2026, month: 11 }, status: "open", projected_total: money(1638.25), installments: [{ transaction_id: 11, series_id: "ser-1", amount: money(489.9), installment_number: 3, total_installments: 10, due_date: "2026-12-07", paid_installment_numbers: paid }] }], remaining_balance: { complete: true, series: [] } }) },
  { match: /^\/accounts$/, reply: () => ok([{ id: "acc-1", name: "Itaú corrente", currency: "BRL", is_active: true, initial_date: "2026-01-01" }]) },
];
let http;
beforeEach(() => clearRequestMemory());
afterEach(() => { cleanup(); http?.uninstall(); });

function Trigger() {
  const actions = useCardActions();
  return <><button type="button" onClick={() => actions.openDeletePurchase({ card: CARD, transaction: TX })}>excluir</button><button type="button" onClick={() => actions.notices.undo()}>desfazer</button><output data-testid="notice">{actions.notices.notice?.text ?? ""}</output></>;
}
function mount({ r = routes(), deleteTransactions = vi.fn(async () => ({ trashIds: [501, 502] })), restore = vi.fn(async () => {}), reload = [] } = {}) {
  http = installHttp(r);
  render(<CardActionsHost organizationId="o1" today="2026-11-27" reload={reload} deleteTransactions={deleteTransactions} restore={restore}><Trigger /></CardActionsHost>);
  return { deleteTransactions, restore };
}

describe("Excluir a compra: sem fatura paga (JN.16, N36a)", () => {
  it("exclui direto, avisa 'Compra parcelada excluída' e o Desfazer restaura da lixeira", async () => {
    const reload = vi.fn();
    const { deleteTransactions, restore } = mount({ r: routes({ paid: [] }), reload: [reload] });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "excluir" }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent("Compra parcelada excluída"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(deleteTransactions).toHaveBeenCalledTimes(1);
    expect(deleteTransactions).toHaveBeenCalledWith({ ids: [11] });
    expect(reload).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "desfazer" }));
    await waitFor(() => expect(restore).toHaveBeenCalledWith({ trashIds: [501, 502] }));
    expect(reload).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("notice")).toHaveTextContent(/^$/);
  });

  it("falha ao excluir: aviso 'Não foi possível salvar' sem Desfazer e nada recarregado", async () => {
    const reload = vi.fn();
    mount({ r: routes({ paid: [] }), deleteTransactions: vi.fn(async () => { throw new Error("boom"); }), reload: [reload] });
    await userEvent.setup().click(screen.getByRole("button", { name: "excluir" }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent("Não foi possível salvar"));
    expect(reload).not.toHaveBeenCalled();
  });

  it("falha ao desfazer: o aviso vira 'Não foi possível salvar'", async () => {
    mount({ r: routes({ paid: [] }), restore: vi.fn(async () => { throw new Error("boom"); }) });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "excluir" }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent("Compra parcelada excluída"));
    await user.click(screen.getByRole("button", { name: "desfazer" }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent("Não foi possível salvar"));
  });
});

describe("Excluir a compra: com parcela em fatura paga (JN.24, N36a)", () => {
  it("pede confirmação com os efeitos de cada fatura paga e só exclui ao confirmar", async () => {
    const { deleteTransactions } = mount();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "excluir" }));
    expect(await screen.findByRole("dialog", { name: "Excluir Notebook Dell?" })).toBeInTheDocument();
    expect(deleteTransactions).not.toHaveBeenCalled();
    expect(screen.getAllByTestId("paid-effect-line").map((el) => el.textContent)).toEqual([
      "A fatura de setembro (paga) passa a somar R$ 410,10.",
      "O saldo da conta Itaú corrente muda +R$ 489,90 desde 07/10.",
      "A fatura de outubro (paga) passa a somar R$ 674,40.",
      "O saldo da conta Itaú corrente muda +R$ 489,90 desde 07/11.",
      "A fatura de outubro foi conferida com a do banco e deixa de bater.",
    ]);
    await user.click(screen.getByRole("button", { name: "Excluir a compra" }));
    await waitFor(() => expect(deleteTransactions).toHaveBeenCalledWith({ ids: [11] }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent("Compra parcelada excluída"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Cancelar não exclui nada", async () => {
    const { deleteTransactions } = mount();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "excluir" }));
    await user.click(await screen.findByRole("button", { name: "Cancelar" }));
    expect(deleteTransactions).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("sem como saber se há fatura paga (erro ao ler), pergunta antes em vez de apagar", async () => {
    const { deleteTransactions } = mount({ r: [{ match: /./, reply: () => ({ status: 500, data: {} }) }] });
    await userEvent.setup().click(screen.getByRole("button", { name: "excluir" }));
    expect(await screen.findByRole("dialog", { name: "Excluir Notebook Dell?" })).toBeInTheDocument();
    expect(deleteTransactions).not.toHaveBeenCalled();
  });
});
