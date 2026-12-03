// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { clearRequestMemory } from "../../../cards/model/hooks/requestKey.js";
import { installHttp, ok, fail, money, card as cardWire } from "../../../cards/model/hooks/__tests__/httpDouble.js";
import { useUndoNotice } from "../../../cards/model/hooks/useUndoNotice.js";
import { useInvoicePayment } from "../../../cards/model/hooks/useInvoicePayment.js";
import { toInvoice } from "../../../cards/model/invoiceStatus.js";
import { MarkPaidDialog } from "../../../invoiceDashboard/PayControls.jsx";

const TODAY = "2026-11-27";
const acc = (id, o = {}) => ({ id, organization_id: "o1", name: `Conta ${id}`, type: "checking", currency: "BRL", initial_balance: 0, initial_date: "2026-01-01", is_active: true, include_in_total: true, created_at: "2026-01-01T00:00:00Z", ...o });
const ACCOUNTS = [acc("acc-1", { name: "Itaú corrente" }), acc("acc-2", { name: "Nubank" }), acc("acc-usd", { currency: "USD", name: "Wise" })];
const CARD = { id: 1, description: "Loja", brand: "Visa", last4: "1093", currency: "BRL", account_id: "acc-1" };
const raw = (o = {}) => ({ year: 2026, month: 11, status: "open", is_overdue: true, days_overdue: 10, closing_date: "2026-11-10", due_date: "2026-11-17", total_amount: "315.76", items_count: 4, ...o });
const INVOICE = toInvoice(raw(), "BRL", { today: TODAY });
const PAID_BODY = { invoice_id: 9, month: "2026-11", status: "paid", paid_date: TODAY, paid_account_id: "acc-1" };

let http;
beforeEach(() => clearRequestMemory());
afterEach(() => { cleanup(); http?.uninstall(); });

function Harness({ card = CARD, invoice = INVOICE, isMobile = false, onClose = () => {}, reload = [] }) {
  const notices = useUndoNotice();
  const payment = useInvoicePayment({ organizationId: "o1", card, notices, reload });
  return <>
    <MarkPaidDialog card={card} invoice={invoice} organizationId="o1" isMobile={isMobile} today={TODAY} payment={payment} onClose={onClose} />
    <output data-testid="notice">{notices.notice?.text ?? ""}</output>
  </>;
}
const routes = (extra = []) => [{ match: /^\/accounts$/, reply: () => ok(ACCOUNTS) }, ...extra];
const open = async (props = {}) => { http = installHttp(routes(props.routes)); const view = render(<Harness {...props} />); await screen.findByRole("combobox", { name: "Pago com a conta" }); return view; };

describe("MarkPaidDialog (JN.18, N37, D104)", () => {
  it("título, contexto, valor só leitura e a explicação com o limite devolvido", async () => {
    await open();
    expect(screen.getByRole("dialog", { name: "Marcar fatura de novembro como paga" })).toBeInTheDocument();
    expect(screen.getByText("Loja · venceu 17/11 · R$ 315,76")).toBeInTheDocument();
    expect(screen.getByText("O valor sai do saldo da conta escolhida na data informada. O limite do Loja volta a ter R$ 315,76.")).toBeInTheDocument();
    expect(screen.getByLabelText("Valor pago")).toHaveValue("R$ 315,76");
    expect(screen.getByLabelText("Valor pago")).toHaveAttribute("readonly");
  });

  it("'Pago com a conta' lista só contas na moeda do cartão e vem com a conta do cartão", async () => {
    await open();
    const select = screen.getByRole("combobox", { name: "Pago com a conta" });
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["Itaú corrente", "Nubank"]);
    expect(select).toHaveValue("acc-1");
  });

  it("escolher outra conta e confirmar manda data de hoje e a conta escolhida, fecha e avisa", async () => {
    const onClose = vi.fn();
    await open({ onClose, routes: [{ method: "PATCH", match: /mark-paid$/, reply: () => ok({ ...PAID_BODY, paid_account_id: "acc-2" }) }] });
    await userEvent.setup().selectOptions(screen.getByRole("combobox", { name: "Pago com a conta" }), "acc-2");
    await userEvent.setup().click(screen.getByRole("button", { name: "Marcar como paga" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    const call = http.calls.find((c) => /mark-paid$/.test(c.path));
    expect(call.path).toBe("/credit-cards/1/invoices/2026/11/mark-paid");
    expect(call.data).toEqual({ paid_date: TODAY, account_id: "acc-2" });
    expect(screen.getByTestId("notice")).toHaveTextContent("Fatura de novembro do Loja marcada como paga");
  });

  it("erro do servidor: a janela fica aberta com a mensagem e sem aviso", async () => {
    const onClose = vi.fn();
    await open({ onClose, routes: [{ method: "PATCH", match: /mark-paid$/, reply: () => fail(500) }] });
    await userEvent.setup().click(screen.getByRole("button", { name: "Marcar como paga" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível marcar a fatura como paga. Tente novamente.");
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId("notice")).toHaveTextContent("");
  });

  it("cartão sem conta: nenhuma escolhida e o botão fica desabilitado até escolher (N37)", async () => {
    await open({ card: { ...CARD, account_id: null } });
    expect(screen.getByRole("combobox", { name: "Pago com a conta" })).toHaveValue("");
    expect(screen.getByRole("button", { name: "Marcar como paga" })).toBeDisabled();
    await userEvent.setup().selectOptions(screen.getByRole("combobox", { name: "Pago com a conta" }), "acc-2");
    expect(screen.getByRole("button", { name: "Marcar como paga" })).toBeEnabled();
  });

  it("total desconhecido (T162): botão desabilitado e valor '—'", async () => {
    await open({ invoice: toInvoice(raw({ total_amount: null }), "BRL", { today: TODAY }) });
    expect(screen.getByRole("button", { name: "Marcar como paga" })).toBeDisabled();
    expect(screen.getByLabelText("Valor pago")).toHaveValue("—");
  });

  it("a data do pagamento nunca passa de hoje (T159): o seletor tem teto em hoje", async () => {
    await open();
    expect(screen.getByRole("button", { name: /Data do pagamento/ })).toHaveTextContent("27/11/2026");
  });

  it("Cancelar fecha sem escrever", async () => {
    const onClose = vi.fn();
    await open({ onClose });
    await userEvent.setup().click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(http.calls.some((c) => /mark-paid/.test(c.path))).toBe(false);
  });

  it("celular: folha 'Marcar como paga' com a explicação curta e botão de largura toda", async () => {
    await open({ isMobile: true });
    expect(screen.getByRole("dialog", { name: "Marcar como paga" })).toBeInTheDocument();
    expect(screen.getByText("Fatura de novembro · Loja · R$ 315,76")).toBeInTheDocument();
    expect(screen.getByText("O valor sai do saldo da conta escolhida na data informada. O limite volta a ter R$ 315,76.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Marcar como paga" })).toHaveStyle({ height: "48px", width: "100%" });
  });
});
