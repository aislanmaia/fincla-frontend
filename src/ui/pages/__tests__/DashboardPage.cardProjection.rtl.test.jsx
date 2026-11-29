/** @vitest-environment jsdom */

import React from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { setupServer } from "msw/node";
import { HttpResponse, http } from "msw";
import { DashboardPage } from "../DashboardPage.jsx";
import { FinclaPageContext } from "../../routing/finclaPageContext.jsx";
import { FAKE_TODAY, apiAccountBalance, balanceSummary, dashboardApi, defaultSummary } from "../../../test/fakeDashboardApi.js";

/**
 * Projeção do saldo depois de pagar o cartão (decisão do Owner, 29/11): Saldo total − faturas não pagas, da mesma
 * fonte das faturas. Saldo 5.000; fatura de 1.638,25 → projeção R$ 3.362 (inteiro).
 */
vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }) => <div>{children}</div>,
  CartesianGrid: () => null,
  ComposedChart: ({ children }) => <div>{children}</div>,
  Line: () => null,
  ReferenceLine: () => null,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}));

const server = setupServer();
let api;
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(FAKE_TODAY);
  localStorage.clear();
});
afterEach(() => {
  server.resetHandlers();
  cleanup();
  vi.useRealTimers();
});

const card = (id, currency = "BRL", name = "Principal") => ({ id, public_id: `00000000-0000-4000-8000-00000000000${id}`, description: name, brand: "Visa", last4: `48${id}1`, currency, credit_limit: { amount: "4000.00", currency }, available_limit: { amount: "2000.00", currency }, limit_usage_percent: 50 });
const invoice = (amount, currency = "BRL") => ({ month: "2026-04", due_date: "2026-04-25", closing_date: "2026-04-10", status: "closed", is_overdue: false, paid_date: null, total_amount: amount == null ? null : { amount, currency } });
const BEFORE = 5000;
const AFTER_PAY = 3361.75;

const serverBalance = () => (api.calls.markPaid.length - api.calls.unmarkPaid.length > 0 ? AFTER_PAY : BEFORE);

function serve(overrides = {}) {
  api = dashboardApi({
    summary: { ...defaultSummary(), total_transactions: 3 },
    balanceSummary: balanceSummary(BEFORE),
    balanceAt: { "2026-03-31": balanceSummary(4000) },
    accounts: [{ id: "a0", name: "Conta corrente", type: "checking", institution: "Banco", include_in_total: true }],
    alerts: [],
    cards: [card(7)],
    closedInvoices: { 7: { "2026-04": invoice("1638.25") } },
    ...overrides,
  });
  server.resetHandlers(
    http.get("*/v1/balances", ({ request }) => {
      const at = new URL(request.url).searchParams.get("at_date");
      const amount = at ? 4321 : serverBalance();
      return HttpResponse.json({
        as_of: "2026-04-15T12:00:00",
        total: { amount: String(amount), currency: "BRL" },
        accounts: [apiAccountBalance({ id: "a0", name: "Conta corrente", balance: amount, currency: "BRL" })],
      });
    }),
    ...api.handlers,
  );
}

async function renderDash(props = {}) {
  render(
    <FinclaPageContext.Provider value={{ pages: {}, user: { first_name: "Rafael" } }}>
      <DashboardPage onNav={vi.fn()} stateCtrl={{ mounted: true, isMobile: false, ...props }} dataMode="live" organizationId="org-proj" declaredMonthlyIncome={4800} onNewTx={vi.fn()} />
    </FinclaPageContext.Provider>,
  );
  await screen.findByTestId("alerts-card");
  await waitFor(() => expect(screen.getByTestId("overview-balance-BRL")).toHaveTextContent("R$ 5.000,00"));
}

const norm = (el) => el.textContent.replace(/\s+/g, " ").trim();
const projection = () => screen.queryByTestId("overview-card-projection");
/** Dá tempo de as faturas chegarem antes de afirmar que a projeção NÃO existe. */
const settled = async () => { await screen.findByText("Faturas dos cartões").catch(() => {}); await new Promise((r) => setTimeout(r, 600)); };

describe("Projeção após pagar o cartão", () => {
  it("com fatura a pagar: logo abaixo do Saldo total, valor inteiro, e o '?' diz o texto exato com o total a pagar", async () => {
    serve();
    await renderDash();
    await waitFor(() => expect(projection()).not.toBeNull());
    expect(norm(projection())).toBe("Projeção após pagar o cartão: R$ 3.362?");
    const balance = screen.getByTestId("overview-balance-BRL");
    expect(balance.compareDocumentPosition(projection()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(balance.parentElement.nextElementSibling).toBe(projection());
    fireEvent.click(within(projection()).getByRole("button", { name: "O que é a projeção após pagar o cartão" }));
    expect(screen.getByRole("tooltip")).toHaveTextContent("O saldo é o dinheiro que está nas suas contas agora. A projeção desconta as compras no cartão que ainda vão sair da conta quando a fatura for paga (R$ 1.638).");
  });

  it("a linha do começo do período passa a ter resultado e projeção; sem projeção fica o texto de antes", async () => {
    serve();
    await renderDash();
    await waitFor(() => expect(screen.getByTestId("overview-opening-balance")).toHaveTextContent("O período começou com R$ 4.000 · resultado +R$ 600 · projeção R$ 3.362"));
  });

  it("sem fatura: nada de projeção, e a linha do começo do período é a de sempre", async () => {
    serve({ cards: [], closedInvoices: {} });
    await renderDash();
    await settled();
    expect(projection()).toBeNull();
    await waitFor(() => expect(screen.getByTestId("overview-opening-balance")).toHaveTextContent("O período começou com saldo de R$ 4.000,00"));
  });

  it("valor da fatura desconhecido: nada de projeção (nunca zero)", async () => {
    serve({ closedInvoices: { 7: { "2026-04": invoice(null) } } });
    await renderDash();
    await settled();
    expect(projection()).toBeNull();
    expect(screen.getByTestId("overview-balance-BRL")).toHaveTextContent("R$ 5.000,00");
  });

  it("duas moedas nas faturas: nada de projeção", async () => {
    serve({ cards: [card(7), card(8, "USD", "Dólar")], closedInvoices: { 7: { "2026-04": invoice("1638.25") }, 8: { "2026-04": invoice("90.00", "USD") } } });
    await renderDash();
    await waitFor(() => expect(screen.getAllByRole("tab").length).toBeGreaterThanOrEqual(2));
    expect(projection()).toBeNull();
  });

  it("pagar tira a projeção (nada mais a pagar) e desfazer a traz de volta, sem recarregar", async () => {
    serve();
    await renderDash();
    await waitFor(() => expect(projection()).not.toBeNull());
    fireEvent.click(within(screen.getByTestId("invoices-card")).getByRole("button", { name: "Marcar como paga" }));
    await waitFor(() => expect(screen.getByTestId("overview-balance-BRL")).toHaveTextContent("R$ 3.361,75"));
    expect(projection()).toBeNull();
    fireEvent.click(await within(screen.getByTestId("invoices-card")).findByRole("button", { name: "Desfazer pagamento" }));
    await waitFor(() => expect(screen.getByTestId("overview-balance-BRL")).toHaveTextContent("R$ 5.000,00"));
    await waitFor(() => expect(norm(projection())).toBe("Projeção após pagar o cartão: R$ 3.362?"));
  });

  it("período encerrado: não há projeção", async () => {
    serve({ orgBalancesAt: {} });
    await renderDash();
    await waitFor(() => expect(projection()).not.toBeNull());
    fireEvent.click(document.querySelector('button[aria-haspopup="dialog"]'));
    fireEvent.click(await screen.findByRole("menuitemradio", { name: /Mês passado/ }));
    await waitFor(() => expect(screen.getByTestId("overview-balance-BRL")).toHaveTextContent("R$ 4.321,00"));
    expect(projection()).toBeNull();
  });
});
