// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { clearRequestMemory } from "../../../cards/model/hooks/requestKey.js";
import { installHttp, ok } from "../../../cards/model/hooks/__tests__/httpDouble.js";
import { toInvoice } from "../../../cards/model/invoiceStatus.js";
import { CardActionsHost } from "../CardActionsHost.jsx";
import { useCardActions } from "../useCardActions.js";

const money = (amount, currency = "BRL") => ({ amount: Number(amount).toFixed(2), currency });
const CARD = { id: 12, description: "Principal", brand: "Visa", last4: "4821", currency: "BRL", account_id: "acc-1", closing_day: 30, due_day: 7 };
const TODAY = "2026-11-27";
const TX = {
  id: 11, description: "Notebook Dell", value: money(4899), series_id: "ser-1", invoice: { year: 2026, month: 11 },
  tags: { categoria: [{ id: "cat-tech", label: "Eletrônicos" }] },
  installment_info: [{ installment_number: 3, total_installments: 10, due_date: "2026-12-07", amount: money(489.9), purchase_date: "2026-09-05" }],
};
const INVOICE = toInvoice({ year: 2026, month: 11, status: "open", is_overdue: false, days_overdue: 0, closing_date: "2026-11-10", due_date: "2026-12-02", total_amount: "1165.18", items_count: 4 }, "BRL", { today: TODAY });
const acc = (id, name) => ({ id, organization_id: "o1", name, type: "checking", currency: "BRL", initial_balance: 0, initial_date: "2026-01-01", is_active: true, include_in_total: true, created_at: "2026-01-01T00:00:00Z" });
const ROUTES = (extra = []) => [
  ...extra,
  { match: /^\/accounts$/, reply: () => ok([acc("acc-1", "Itaú corrente")]) },
  { match: /^\/tags\/catalog$/, reply: () => ok({ categories: [] }) },
  { match: /future-commitments$/, reply: () => ok({ monthly_breakdown: [], by_invoice: [], remaining_balance: { complete: true, series: [] } }) },
  { match: /\/invoices\/history$/, reply: () => ok({ monthly_data: [] }) },
];
let http;
beforeEach(() => clearRequestMemory());
afterEach(() => { cleanup(); http?.uninstall(); });

function Trigger({ args }) {
  const actions = useCardActions();
  return <>
    <button type="button" onClick={() => actions.openPurchase({ card: CARD, transaction: TX })}>abrir-painel</button>
    <button type="button" onClick={() => actions.openMarkPaid({ card: CARD, invoice: INVOICE })}>abrir-paga</button>
    <button type="button" onClick={() => actions.openMoveInstallment({ card: CARD, rows: [TX] })}>abrir-mover</button>
    <button type="button" onClick={() => actions.openDeletePurchase({ card: CARD, transaction: TX })}>abrir-excluir</button>
    <button type="button" onClick={() => actions.openReconcile({ card: CARD, invoice: INVOICE })}>abrir-conferir</button>
    <output data-testid="notice">{actions.notices.notice?.text ?? ""}</output>
    {args}
  </>;
}
function mount(hostProps = {}, routes = ROUTES()) {
  http = installHttp(routes);
  return render(<CardActionsHost organizationId="o1" today={TODAY} canReconcile onOpenInstallments={vi.fn()} onNewRefund={vi.fn()} {...hostProps}><Trigger /></CardActionsHost>);
}

describe("CardActionsHost: desenha a superfície aberta (FE-T01)", () => {
  it.each([
    ["abrir-painel", "Notebook Dell"],
    ["abrir-paga", "Marcar fatura de novembro como paga"],
    ["abrir-mover", "Mover Notebook Dell para outra fatura"],
    ["abrir-conferir", "Conciliar fatura"],
  ])("%s abre a janela '%s' e Esc fecha", async (button, name) => {
    mount();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: button }));
    expect(await screen.findByRole("dialog", { name })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name })).toBeNull());
  });

  it("do painel, 'Mover para outra fatura' troca a gaveta pela janela de mover", async () => {
    mount();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "abrir-painel" }));
    await user.click(await screen.findByRole("button", { name: /Mover para outra fatura/ }));
    expect(await screen.findByRole("dialog", { name: "Mover Notebook Dell para outra fatura" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Notebook Dell" })).toBeNull();
  });

  it("do painel, 'Lançar estorno' chama o formulário da tela e fecha a gaveta", async () => {
    const onNewRefund = vi.fn();
    mount({ onNewRefund });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "abrir-painel" }));
    await user.click(await screen.findByRole("button", { name: /Lançar estorno/ }));
    expect(onNewRefund).toHaveBeenCalledWith({ card: CARD, transaction: TX });
    expect(screen.queryByRole("dialog", { name: "Notebook Dell" })).toBeNull();
  });

  it("do painel, 'Ver as 10 parcelas' chama a tela e fecha a gaveta", async () => {
    const onOpenInstallments = vi.fn();
    mount({ onOpenInstallments });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "abrir-painel" }));
    await user.click(await screen.findByRole("button", { name: "Ver as 10 parcelas" }));
    expect(onOpenInstallments).toHaveBeenCalledWith({ card: CARD, transaction: TX });
    expect(screen.queryByRole("dialog", { name: "Notebook Dell" })).toBeNull();
  });

  it("marcar como paga pela casca: escreve, mostra o aviso com Desfazer e o Desfazer chama unmark-paid", async () => {
    const reload = vi.fn();
    mount({ reload: [reload] }, ROUTES([
      { method: "PATCH", match: /mark-paid$/, reply: () => ok({ invoice_id: 9, month: "2026-11", status: "paid", paid_date: TODAY, paid_account_id: "acc-1" }) },
      { method: "PATCH", match: /unmark-paid$/, reply: () => ok({ invoice_id: 9, month: "2026-11", status: "open" }) },
    ]));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "abrir-paga" }));
    await screen.findByRole("combobox", { name: "Pago com a conta" });
    await user.click(screen.getByRole("button", { name: "Marcar como paga" }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent("Fatura de novembro do Principal marcada como paga"));
    expect(screen.queryByRole("dialog", { name: "Marcar fatura de novembro como paga" })).toBeNull();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(http.calls.some((c) => /unmark-paid/.test(c.path))).toBe(false);
    // A7: o Desfazer da INTERFACE (o aviso que o host desenha) chama unmark-paid e recarrega de novo.
    await user.click(screen.getByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(http.calls.some((c) => /unmark-paid$/.test(c.path))).toBe(true));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Desfazer" })).toBeNull());
  });

  it("o host desenha o aviso TO.01/TO.02 e ele some sozinho em 10 s (antes N38, A5)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      mount({}, ROUTES([{ method: "PATCH", match: /mark-paid$/, reply: () => ok({ invoice_id: 9, month: "2026-11", status: "paid", paid_date: TODAY, paid_account_id: "acc-1" }) }]));
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      await user.click(screen.getByRole("button", { name: "abrir-paga" }));
      await screen.findByRole("combobox", { name: "Pago com a conta" });
      await user.click(screen.getByRole("button", { name: "Marcar como paga" }));
      const toast = (await screen.findByRole("button", { name: "Desfazer" })).closest("[role=status]");
      expect(toast).toHaveTextContent("Fatura de novembro do Principal marcada como paga");
      expect(within(toast).getByRole("button", { name: "Desfazer" })).toBeInTheDocument();
      await act(async () => { vi.advanceTimersByTime(9000); });
      expect(screen.getByRole("button", { name: "Desfazer" })).toBeInTheDocument();
      await act(async () => { vi.advanceTimersByTime(1500); });
      expect(screen.queryByRole("button", { name: "Desfazer" })).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it("abrir outro fluxo apaga o aviso anterior (N38) e fechar a janela não apaga", async () => {
    mount({}, ROUTES([{ method: "PATCH", match: /mark-paid$/, reply: () => ok({ invoice_id: 9, month: "2026-11", status: "paid", paid_date: TODAY, paid_account_id: "acc-1" }) }]));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "abrir-paga" }));
    await screen.findByRole("combobox", { name: "Pago com a conta" });
    await user.click(screen.getByRole("button", { name: "Marcar como paga" }));
    await waitFor(() => expect(screen.getByTestId("notice")).not.toHaveTextContent(/^$/));
    await user.click(screen.getByRole("button", { name: "abrir-painel" }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent(/^$/));
  });
});
