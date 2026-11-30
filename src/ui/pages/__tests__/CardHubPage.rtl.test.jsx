/** @vitest-environment jsdom */

import React from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

const { navigateMock, searchMock } = vi.hoisted(() => ({ navigateMock: vi.fn(), searchMock: { value: {} } }));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigateMock,
  useSearch: () => searchMock.value,
}));

import { CardHubPage } from "../CardHubPage.jsx";
import { T } from "../../tokens";
import { clearDashboardCache, readCachedInvoices, writeCachedInvoices } from "../../features/dashboard/dashboardCache.js";
import { MobileChromeContext, useMobileChromeStore } from "../../layouts/mobileChrome.js";
import { MobileTopBar } from "../../layouts/MobileTopBar.jsx";

const ORG = "11111111-1111-4111-8111-111111111111";
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 4, 12, 0, 0));
  navigateMock.mockReset();
  searchMock.value = {};
});
afterEach(() => {
  server.resetHandlers();
  cleanup();
  vi.useRealTimers();
});

const money = (amount, currency = "BRL") => ({ amount, currency });
const publicIdFor = (id) => `00000000-0000-4000-8000-${String(id).padStart(12, "0")}`;

const cardFixture = (over = {}) => ({
  id: over.id ?? 1,
  public_id: publicIdFor(over.id ?? 1),
  organization_id: ORG,
  last4: "7112",
  brand: "Visa",
  due_day: 10,
  closing_day: 15,
  description: "Azul",
  color: "#1a1a2e",
  notes: "Pedir aumento de limite em dezembro.",
  account_id: "22222222-2222-4222-8222-222222222222",
  currency: "BRL",
  credit_limit: money("10000.00"),
  available_limit: money("6500.00"),
  used_limit: money("3500.00"),
  limit_usage_percent: 35,
  ...over,
});

const histRow = (year, month, status, total, items) => ({
  year, month, month_name: "", total_amount: money(total), status, items_count: items, top_category: "Alimentação",
});

const historyFixture = () => ({
  card_id: 1,
  card_name: "Azul",
  period_start: "2026-05-01",
  period_end: "2026-10-31",
  summary: { total_spent: money("0"), average_monthly: money("0"), highest_month: null, lowest_month: null },
  monthly_data: [
    histRow(2026, 8, "paid", "7340.00", 51),
    histRow(2026, 9, "closed", "6940.00", 58),
    histRow(2026, 10, "open", "8129.51", 62),
  ],
});

const currentFixture = (over = {}) => ({
  month: "2026-10",
  due_date: "2026-10-10",
  total_amount: money("8129.51"),
  status: "open",
  items: [],
  closing_date: "2026-10-15",
  days_until_due: 6,
  is_overdue: false,
  paid_date: null,
  previous_month_total: money("6940.00"),
  month_over_month_change: 17.1,
  limit_usage_percent: 65,
  items_count: 62,
  category_breakdown: [],
  ...over,
});

const futureFixture = (over = {}) => ({
  card_id: 1,
  card_name: "Azul",
  card_last4: "7112",
  credit_limit: money("10000.00"),
  current_available_limit: money("6500.00"),
  summary: { total_committed: money("0"), average_monthly: money("0"), lowest_month: null, highest_month: null },
  monthly_breakdown: [
    { year: 2026, month: 11, month_name: "novembro", total_amount: money("6050.28"), limit_usage_percent: 20, installments_count: 7, top_installments: [] },
    { year: 2026, month: 12, month_name: "dezembro", total_amount: money("5050.27"), limit_usage_percent: 15, installments_count: 5, top_installments: [] },
  ],
  remaining_balance: {
    complete: true, gross_amount: money("12000.00"), linked_refunds_amount: money("500.00"), net_amount: money("11500.00"),
    series: [
      { series_id: "a", description: "Notebook", category_name: null, remaining_installments: 4, remaining_amount: money("8000.00"), linked_refunds_amount: money("500.00"), last_due_date: "2027-10-10", next_amount: money("2000.00") },
      { series_id: "b", description: "Sofá", category_name: null, remaining_installments: 2, remaining_amount: money("4000.00"), linked_refunds_amount: money("0"), last_due_date: "2026-12-10", next_amount: money("2000.00") },
    ],
  },
  ending_soon: [],
  insights: [],
  ...over,
});

const overdueFixture = (over = {}) => ({
  count: 2,
  total_amount: money("1350.00"),
  by_currency: [money("1350.00")],
  oldest_due_date: "2026-08-10",
  items: [
    { credit_card_id: 1, card_name: "Azul", invoice_id: 41, month: "2026-07", due_date: "2026-08-10", amount: money("1000.00"), days_overdue: 55 },
    { credit_card_id: 1, card_name: "Azul", invoice_id: 42, month: "2026-08", due_date: "2026-09-10", amount: money("350.00"), days_overdue: 24 },
  ],
  ...over,
});

/** Backend de mentira na camada HTTP: o cliente, o adapter e o hook reais rodam por cima. */
function mockApi({ cards = [cardFixture()], history, current, future, patch, transactions = [], create, createCurrency = "BRL", overdue } = {}) {

  const patched = [];
  const posted = [];
  let currentCards = cards;
  server.use(
    // A moeda base da organização (o diálogo de novo cartão a lê).
    http.get("*/v1/organizations/:id", ({ params }) => HttpResponse.json({ id: params.id, name: "Org", base_currency: "BRL" })),
    http.get("*/v1/credit-cards", () => (cards === "fail"
      ? HttpResponse.json({ detail: "boom" }, { status: 500 })
      : HttpResponse.json(currentCards))),
    http.post("*/v1/credit-cards", async ({ request }) => {
      const body = await request.json();
      posted.push(body);
      if (create === "fail") return HttpResponse.json({ detail: "Não foi possível cadastrar." }, { status: 500 });
      const created = cardFixture({
        ...body, id: 9, currency: createCurrency,
        credit_limit: money(String(body.credit_limit), createCurrency),
        available_limit: money(String(body.credit_limit), createCurrency),
        used_limit: money("0", createCurrency),
        limit_usage_percent: 0,
      });
      currentCards = [...currentCards, created];
      return HttpResponse.json(created);
    }),
    http.get("*/v1/credit-cards/overdue-invoices", () => (overdue === "fail"
      ? HttpResponse.json({ detail: "boom" }, { status: 500 })
      : HttpResponse.json(overdue ?? overdueFixture({ count: 0, items: [] })))),
    http.get("*/v1/credit-cards/:id/invoices/history", () => (history === "fail"
      ? HttpResponse.json({ detail: "boom" }, { status: 500 })
      : HttpResponse.json(history ?? historyFixture()))),
    http.get("*/v1/credit-cards/:id/invoices/current", ({ request }) => (current === "empty"
      ? new URL(request.url).searchParams.get("empty_as_null") === "true"
        ? HttpResponse.json(null)
        : HttpResponse.json({ detail: "Opt in to empty invoice response" }, { status: 400 })
      : current === "fail"
        ? HttpResponse.json({ detail: "boom" }, { status: 500 })
        : HttpResponse.json(current ?? currentFixture()))),
    http.get("*/v1/credit-cards/:id/future-commitments", () => HttpResponse.json(future ?? futureFixture())),
    http.get("*/v1/transactions", ({ request }) => {
      if (transactions === "fail") return HttpResponse.json({ detail: "boom" }, { status: 500 });
      const cardId = Number(new URL(request.url).searchParams.get("credit_card_id"));
      const rows = transactions.filter((row) => row.credit_card_id === cardId);
      return HttpResponse.json({ data: rows.slice(0, 4), pagination: { total: rows.length } });
    }),
    http.patch("*/v1/credit-cards/:id", async ({ request, params }) => {
      const body = await request.json();
      patched.push({ url: new URL(request.url), body });
      if (patch === "fail") return HttpResponse.json({ detail: "falha no servidor" }, { status: 500 });
      const existing = currentCards.find((card) => card.id === Number(params.id));
      const updated = { ...existing, ...body, notes: body.notes === "" ? null : body.notes ?? existing.notes };
      if (body.credit_limit !== undefined) {
        updated.credit_limit = money(String(body.credit_limit));
        updated.available_limit = money(String(body.credit_limit));
        updated.limit_usage_percent = 0;
      }
      currentCards = currentCards.map((card) => card.id === updated.id ? updated : card);
      return HttpResponse.json(updated);
    }),
  );
  patched.posted = posted;
  return patched;
}

const renderHub = (props = {}) => render(
  <CardHubPage organizationId={ORG} dataMode="live" onNewItem={vi.fn()} {...props} />,
);

const currentPanel = () => screen.getByTestId("hub-current-invoice");
const otherRows = () => screen.getByTestId("hub-other-invoices");
const applyCardNavigation = (view) => {
  const navigation = navigateMock.mock.calls.at(-1)?.[0];
  expect(navigation?.to).toBe("/cards");
  searchMock.value = navigation.search(searchMock.value);
  view.rerender(<CardHubPage organizationId={ORG} dataMode="live" onNewItem={vi.fn()} />);
};

async function fillCardForm(user) {
  await user.type(screen.getByPlaceholderText(/Nubank, Itaú/), "Banco Azul");
  await user.type(screen.getByPlaceholderText(/Nubank Roxinho/), "Cartão Novo");
  await user.type(screen.getByPlaceholderText("1234"), "4321");
  await user.type(screen.getByPlaceholderText("0,00"), "5000");
  await user.type(screen.getByPlaceholderText("ex: 10"), "12");
  // O dia de fechamento é obrigatório desde a migration aa086.
  await user.type(screen.getByPlaceholderText("ex: 3"), "3");
}

describe("CardHubPage — gráficos do Hub", () => {
  it("mostra os gráficos com a série opt-in real e alterna Barras/Linhas", async () => {
    const requests = [];
    const history = historyFixture();
    history.monthly_data[0].category_breakdown = { Alimentação: money("100.00"), Transporte: money("-20.00") };
    history.monthly_data[1].category_breakdown = { Alimentação: money("80.00") };
    history.monthly_data[2].category_breakdown = { Alimentação: money("70.00") };
    mockApi({ history });
    server.use(http.get("*/v1/credit-cards/:id/invoices/history", ({ request }) => {
      requests.push(new URL(request.url));
      return HttpResponse.json(history);
    }));
    const user = userEvent.setup();
    renderHub();
    await screen.findByText("Histórico de faturas");

    expect(requests[0].searchParams.get("include_category_series")).toBe("true");
    expect(screen.getByText("Histórico de faturas")).toBeInTheDocument();
    expect(screen.getByText("Tendência por categoria")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Linhas" }));
    expect(screen.getByRole("img", { name: "Evolução das faturas" })).toBeInTheDocument();
    expect(screen.getByText("Realizado")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /AGO 2026: R\$/i }));
    expect(screen.getByText(/AGO 2026 · Paga/)).toBeInTheDocument();
    await user.hover(screen.getByRole("button", { name: /AGO 2026:.*Transporte -R\$/ }));
    expect(screen.getByRole("tooltip", { name: /Transporte: -R\$/ })).toBeInTheDocument();
  });

});

describe("CardHubPage — cadastro de cartão", () => {
  it("o KPI de comprometido em parcelas abre Parcelas & Compromissos do cartão selecionado", async () => {
    mockApi();
    render(<CardHubPage organizationId={ORG} dataMode="live" onNewItem={vi.fn()} />);
    const kpi = await screen.findByRole("link", { name: /Comprometido em parcelas/ });
    await userEvent.setup().click(kpi);
    expect(navigateMock).toHaveBeenCalledWith({ to: "/cards/$cardId/commitments", params: { cardId: publicIdFor(1) } });
    navigateMock.mockClear();
    kpi.focus();
    await userEvent.setup().keyboard("{Enter}");
    expect(navigateMock).toHaveBeenCalledTimes(1);
    await userEvent.setup().keyboard(" ");
    expect(navigateMock).toHaveBeenCalledTimes(1);
  });

  it("sem public_id o KPI de comprometido em parcelas não vira link", async () => {
    mockApi({ cards: [cardFixture({ public_id: null })] });
    render(<CardHubPage organizationId={ORG} dataMode="live" onNewItem={vi.fn()} />);
    expect(await screen.findByText("Comprometido em parcelas")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Comprometido em parcelas/ })).not.toBeInTheDocument();
  });

  it("cria pelo tile, atualiza a lista e seleciona o criado", async () => {
    const requests = mockApi();
    const user = userEvent.setup();
    const view = renderHub();
    await screen.findByTestId("hub-current-invoice");
    await user.click(screen.getByRole("button", { name: "Novo cartão" }));
    await fillCardForm(user);
    await user.click(screen.getByRole("button", { name: "Adicionar cartão" }));
    await waitFor(() => expect(navigateMock).toHaveBeenCalled());
    applyCardNavigation(view);
    await waitFor(() => expect(screen.getByText(/Cartão selecionado:/)).toHaveTextContent("Cartão Novo •4321"));
    expect(screen.getByText("R$ 5.000,00")).toBeInTheDocument();
    expect(screen.queryByText("Não calculado")).toBeNull();
    expect(requests.posted).toHaveLength(1);
    expect(requests.posted[0]).toMatchObject({ organization_id: ORG, last4: "4321", due_day: 12, closing_day: 3 });
    expect(screen.getAllByRole("button", { name: "Novo cartão" })).toHaveLength(1);
  });

  it("mostra o erro da API e mantém o rascunho para correção", async () => {
    const requests = mockApi({ create: "fail" });
    const user = userEvent.setup();
    renderHub({ isMobile: true });
    await screen.findByTestId("hub-current-invoice");
    await user.click(screen.getByRole("button", { name: "Mais ações do cartão" }));
    await user.click(screen.getByRole("menuitem", { name: "Novo cartão" }));
    await fillCardForm(user);
    await user.click(screen.getByRole("button", { name: "Adicionar cartão" }));

    expect(await screen.findByText(/Não foi possível cadastrar/)).toBeInTheDocument();
    expect(screen.getByPlaceholderText("1234")).toHaveValue("4321");
    expect(requests.posted).toHaveLength(1);
  });

  it("permite cadastro sem cartões prévios e mantém a moeda informada pela API", async () => {
    const requests = mockApi({ cards: [], createCurrency: "EUR" });
    const user = userEvent.setup();
    const view = renderHub();
    await screen.findByText(/Você ainda não cadastrou nenhum cartão/);
    await user.click(screen.getByRole("button", { name: "Cadastrar cartão" }));
    await fillCardForm(user);
    await user.click(screen.getByRole("button", { name: "Adicionar cartão" }));
    await waitFor(() => expect(navigateMock).toHaveBeenCalled());
    applyCardNavigation(view);
    await screen.findByTestId("hub-current-invoice");
    expect(requests.posted).toHaveLength(1);
    expect(screen.getByText(/Cartão selecionado:/)).toHaveTextContent("Cartão Novo •4321");
    expect(screen.getByTestId("kpi-available")).toHaveTextContent("€");
  });
});


describe("CardHubPage — lançamentos recentes", () => {
  const row = (id, cardId, description, type = "expense", currency = "BRL") => ({
    id, credit_card_id: cardId, description, type, value: money("42.50", currency),
    date: "2026-10-04T12:00:00Z", tags: { categoria: [{ name: "Compras" }] },
  });

  it("mostra apenas lançamentos reais do cartão selecionado, com estorno e moeda própria", async () => {
    mockApi({
      cards: [cardFixture(), cardFixture({ id: 2, last4: "2222", description: "Verde" })],
      transactions: [
        { ...row(1, 1, "Mercado"), tags: { categoria: [{ name: "Food & Groceries", label: "Alimentação" }] } },
        row(2, 1, "Estorno loja", "refund", "EUR"), row(3, 2, "Outro cartão"),
      ],
    });
    const user = userEvent.setup();
    const view = renderHub();
    const section = await screen.findByRole("region", { name: "Lançamentos recentes" });
    await within(section).findByText("Mercado");
    expect(section).toHaveTextContent("Alimentação");
    expect(section).not.toHaveTextContent("Food & Groceries");
    expect(section).toHaveTextContent("+€");
    expect(section).not.toHaveTextContent("Outro cartão");
    await user.click(screen.getByText("Verde"));
    applyCardNavigation(view);
    await within(section).findByText("Outro cartão");
    expect(section).not.toHaveTextContent("Mercado");
  });

  it("mostra vazio e erro da fonte sem inventar lançamentos", async () => {
    mockApi({ transactions: [] });
    const view = renderHub();
    const section = await screen.findByRole("region", { name: "Lançamentos recentes" });
    await within(section).findByText("Este cartão ainda não tem lançamentos.");
    view.unmount();
    server.resetHandlers();
    mockApi({ transactions: "fail" });
    renderHub();
    await within(await screen.findByRole("region", { name: "Lançamentos recentes" })).findByRole("alert");
  });

  it("consulta uma página limitada e recarrega após alteração de transações", async () => {
    const requests = [];
    mockApi({ transactions: [row(1, 1, "Mercado")] });
    server.use(http.get("*/v1/transactions", ({ request }) => {
      requests.push(new URL(request.url));
      return HttpResponse.json({ data: [row(requests.length, 1, requests.length === 1 ? "Mercado" : "Farmácia")], pagination: { total: 1 } });
    }));
    const view = renderHub();
    const section = await screen.findByRole("region", { name: "Lançamentos recentes" });
    await within(section).findByText("Mercado");
    expect(requests).toHaveLength(1);
    expect(requests[0].searchParams.get("credit_card_id")).toBe("1");
    expect(requests[0].searchParams.get("limit")).toBe("4");
    expect(requests[0].searchParams.get("date_end")).toBe("2026-10-04");
    view.rerender(<CardHubPage organizationId={ORG} dataMode="live" onNewItem={vi.fn()} transactionsRefreshToken={1} />);
    await within(section).findByText("Farmácia");
    expect(requests).toHaveLength(2);
    await userEvent.setup().click(within(section).getByRole("button", { name: /Ver todas as transações/ }));
    expect(navigateMock).toHaveBeenCalledWith({ to: `/cards/${publicIdFor(1)}/transactions` });
  });
});

describe("CardHubPage — faturas do Hub", () => {
  it("destaca a aberta, mostra quatro estados reais e expande outras faturas inline", async () => {
    mockApi();
    renderHub();
    expect(await screen.findByTestId("hub-current-invoice")).toHaveAttribute("data-status", "open");
    expect(currentPanel()).toHaveTextContent("Outubro 2026");
    expect(currentPanel()).toHaveTextContent("17.1% vs mês anterior");
    expect(currentPanel()).toHaveTextContent("Limite utilizado");
    expect(currentPanel()).toHaveTextContent("65%");
    expect(otherRows()).toHaveTextContent("Fechada");
    expect(otherRows()).toHaveTextContent("Paga");
    expect(otherRows()).toHaveTextContent("Prevista");
    expect([...otherRows().querySelectorAll("a")].map((row) => row.getAttribute("href"))).toEqual([
      `/cards/${publicIdFor(1)}/invoices/2026/9`, `/cards/${publicIdFor(1)}/invoices/2026/8`,
      `/cards/${publicIdFor(1)}/invoices/2026/11`, `/cards/${publicIdFor(1)}/invoices/2026/12`,
    ]);
    expect(screen.getByTestId("invoice-counts")).toHaveTextContent("1 paga · 1 fechada · 1 aberta · 2 previstas");
    expect(screen.queryByRole("dialog", { name: "Todas as faturas" })).toBeNull();
  });

  it("carrega outras faturas ao rolar a lista e cada linha abre o dashboard", async () => {
    const history = { ...historyFixture(), monthly_data: [
      histRow(2026, 4, "paid", "100", 1), histRow(2026, 5, "paid", "100", 1),
      histRow(2026, 6, "paid", "200", 1), histRow(2026, 7, "paid", "200", 1),
      ...historyFixture().monthly_data,
    ] };
    mockApi({ history });
    const user = userEvent.setup();
    renderHub();
    await screen.findByTestId("hub-current-invoice");
    expect(otherRows().querySelectorAll("a")).toHaveLength(6);
    Object.defineProperties(otherRows(), {
      scrollHeight: { configurable: true, value: 800 },
      clientHeight: { configurable: true, value: 300 },
      scrollTop: { configurable: true, writable: true, value: 500 },
    });
    fireEvent.scroll(otherRows());
    expect(otherRows().querySelectorAll("a")).toHaveLength(8);
    const link = otherRows().querySelector(`a[href="/cards/${publicIdFor(1)}/invoices/2026/9"]`);
    expect(link).not.toBeNull();
    await user.click(link);
    expect(navigateMock).toHaveBeenCalledWith({ to: `/cards/${publicIdFor(1)}/invoices/2026/9` });
    expect([...otherRows().querySelectorAll("a")].map((row) => row.getAttribute("href"))).toContain(`/cards/${publicIdFor(1)}/invoices/2026/11`);
  });

  it("revela mais faturas em lotes sucessivos ao chegar ao fim da rolagem", async () => {
    const history = { ...historyFixture(), monthly_data: [
      ...Array.from({ length: 8 }, (_, index) => histRow(index === 0 ? 2025 : 2026, index === 0 ? 12 : index, "paid", "100", 1)),
      ...historyFixture().monthly_data,
    ] };
    mockApi({ history });
    renderHub();
    await screen.findByTestId("hub-current-invoice");
    const list = otherRows();
    expect(list.querySelectorAll("a")).toHaveLength(6);
    Object.defineProperties(list, {
      scrollHeight: { configurable: true, value: 800 },
      clientHeight: { configurable: true, value: 300 },
      scrollTop: { configurable: true, writable: true, value: 500 },
    });
    fireEvent.scroll(list);
    expect(list.querySelectorAll("a")).toHaveLength(10);
    fireEvent.scroll(list);
    expect(list.querySelectorAll("a")).toHaveLength(12);
    expect(screen.queryByRole("button", { name: /outras faturas|Mostrar menos/ })).toBeNull();
  });

  it("marca fatura pagável com data escolhida e atualiza status e histórico sem nova lista de cartões", async () => {
    let paid = false;
    let paidDate = null;
    const requests = [];
    mockApi();
    server.use(
      http.get("*/v1/credit-cards/:id/invoices/history", () => HttpResponse.json(paid ? {
        ...historyFixture(), monthly_data: historyFixture().monthly_data.map((row) => row.month === 10 ? { ...row, status: "paid" } : row),
      } : historyFixture())),
      http.get("*/v1/credit-cards/:id/invoices/current", () => HttpResponse.json(paid ? currentFixture({ status: "paid", paid_date: paidDate }) : currentFixture())),
      http.patch("*/v1/credit-cards/:id/invoices/:year/:month/mark-paid", async ({ request, params }) => {
        requests.push({ url: new URL(request.url), params, body: await request.json() });
        paidDate = requests.at(-1).body.paid_date;
        paid = true;
        return HttpResponse.json({ card_id: 1, year: 2026, month: 10, status: "paid", paid_date: paidDate });
      }),
    );
    const user = userEvent.setup();
    renderHub();
    await screen.findByTestId("hub-current-invoice");
    await user.click(screen.getByRole("button", { name: /Data do pagamento/ }));
    await user.click(within(screen.getByRole("dialog", { name: "Calendário" })).getByRole("button", { name: "3" }));
    await user.click(screen.getByRole("button", { name: /Marcar como paga/ }));
    await waitFor(() => expect(currentPanel()).toHaveAttribute("data-status", "paid"));
    expect(requests).toHaveLength(1);
    expect(requests[0].body).toEqual({ paid_date: "2026-10-03" });
    expect(requests[0].url.searchParams.get("organization_id")).toBe(ORG);
    expect(screen.queryByRole("button", { name: /Marcar como paga/ })).toBeNull();
    expect(screen.getByTestId("invoice-counts")).toHaveTextContent("2 pagas");
  });

  it("pagamento pendente não altera o cartão selecionado depois da troca", async () => {
    let finishPayment;
    mockApi({ cards: [cardFixture(), cardFixture({ id: 2, last4: "4420", description: "Roxo" })] });
    server.use(http.patch("*/v1/credit-cards/:id/invoices/:year/:month/mark-paid", async () => {
      await new Promise((resolve) => { finishPayment = resolve; });
      return HttpResponse.json({ card_id: 1, year: 2026, month: 10, status: "paid", paid_date: "2026-10-04" });
    }));
    const user = userEvent.setup();
    const view = renderHub();
    await screen.findByTestId("hub-current-invoice");
    await user.click(screen.getByRole("button", { name: /Marcar como paga/ }));
    await waitFor(() => expect(finishPayment).toBeTypeOf("function"));
    await user.click(screen.getByText("Roxo"));
    expect(navigateMock).toHaveBeenCalledWith(expect.objectContaining({ to: "/cards" }));
    searchMock.value = { view: "new", card: publicIdFor(2) };
    view.rerender(<CardHubPage organizationId={ORG} dataMode="live" onNewItem={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("Cartão selecionado:")).toHaveTextContent("Roxo"));
    finishPayment();
    await waitFor(() => expect(currentPanel()).toHaveAttribute("data-status", "open"));
    await waitFor(() => expect(screen.queryByText("Carregando faturas…")).toBeNull());
    expect(screen.getByRole("button", { name: /Marcar como paga/ })).toBeInTheDocument();
  });

  it("falha do pagamento preserva fatura e data para nova tentativa", async () => {
    mockApi();
    server.use(http.patch("*/v1/credit-cards/:id/invoices/:year/:month/mark-paid", () => HttpResponse.json({ detail: "error" }, { status: 500 })));
    const user = userEvent.setup();
    renderHub();
    await screen.findByTestId("hub-current-invoice");
    await user.click(screen.getByRole("button", { name: /Marcar como paga/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível marcar");
    expect(currentPanel()).toHaveAttribute("data-status", "open");
    expect(screen.getByRole("button", { name: /Data do pagamento/ })).toHaveAttribute("data-date-value", "2026-10-04");
  });

  it("fatura atual paga não oferece pagamento; fechada não paga oferece", async () => {
    mockApi({ current: currentFixture({ status: "paid", paid_date: "2026-10-02" }) });
    const view = renderHub();
    await screen.findByTestId("hub-current-invoice");
    expect(currentPanel()).toHaveAttribute("data-status", "paid");
    expect(screen.queryByRole("button", { name: /Marcar como paga/ })).toBeNull();
    view.unmount();
    server.resetHandlers();
    mockApi({ current: currentFixture({ status: "closed" }) });
    renderHub();
    await screen.findByTestId("hub-current-invoice");
    expect(currentPanel()).toHaveAttribute("data-status", "closed");
    expect(screen.getByRole("button", { name: /Marcar como paga/ })).toBeInTheDocument();
  });

  it("sem fatura aberta e sem closing_day não inventa total nem oferece pagamento", async () => {
    mockApi({ cards: [cardFixture({ closing_day: null, due_day: null })], current: "empty", history: { ...historyFixture(), monthly_data: [] }, future: futureFixture({ monthly_breakdown: [] }) });
    renderHub();
    await screen.findByTestId("hub-current-invoice");
    expect(currentPanel()).toHaveTextContent("Sem lançamentos");
    expect(currentPanel()).not.toHaveTextContent("R$ 0");
    expect(screen.queryByRole("button", { name: /Marcar como paga/ })).toBeNull();
  });

  it("limita a carga inicial a cinco chamadas (quatro do cartão e uma de faturas vencidas) mesmo com vários cartões e meses", async () => {
    const requests = [];
    const onStart = ({ request }) => {
      const url = new URL(request.url);
      if (url.pathname.includes("/credit-cards")) requests.push(url.pathname);
    };
    server.events.on("request:start", onStart);
    try {
      mockApi({
        cards: Array.from({ length: 7 }, (_, index) => cardFixture({ id: index + 1 })),
        history: { ...historyFixture(), monthly_data: Array.from({ length: 12 }, (_, index) => histRow(2025, index + 1, "paid", "100", 1)) },
      });
      renderHub();
      await screen.findByTestId("hub-current-invoice");
      expect(requests).toHaveLength(5);
      expect(requests).toEqual(expect.arrayContaining([
        "/v1/credit-cards", "/v1/credit-cards/1/invoices/history",
        "/v1/credit-cards/1/invoices/current", "/v1/credit-cards/1/future-commitments",
        "/v1/credit-cards/overdue-invoices",
      ]));
    } finally {
      server.events.removeListener("request:start", onStart);
    }
  });

  it("mobile sem outras faturas não renderiza carrossel vazio", async () => {
    mockApi({ history: { ...historyFixture(), monthly_data: [] }, future: futureFixture({ monthly_breakdown: [] }) });
    renderHub({ isMobile: true });
    await screen.findByTestId("hub-current-invoice");
    expect(screen.queryByTestId("invoice-carousel")).toBeNull();
    expect(screen.queryByTestId("invoice-dots")).toBeNull();
  });

  it("mobile mantém resumo e lista navegável", async () => {
    mockApi();
    const user = userEvent.setup();
    renderHub({ isMobile: true });
    await screen.findByTestId("hub-current-invoice");
    expect(screen.getByTestId("compact-kpis")).toBeInTheDocument();
    expect(screen.getByTestId("invoice-carousel")).toBeInTheDocument();
    expect(screen.getByTestId("invoice-dots").children).toHaveLength(4);
    expect(screen.getByTestId("invoice-carousel").querySelectorAll('[data-testid^="invoice-card-"]')).toHaveLength(4);
    expect(screen.getByTestId("invoice-carousel")).not.toHaveTextContent("Fatura atual");
    expect(screen.getByTestId("all-invoices-open-button")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Azul, final 7112, selecionado/ })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByTestId("invoice-card-2026-11"));
    expect(navigateMock).toHaveBeenCalledWith({ to: `/cards/${publicIdFor(1)}/invoices/2026/11` });
    await user.click(screen.getByTestId("all-invoices-open-button"));
    await user.click(screen.getByTestId("all-invoices-row-2026-09"));
    expect(navigateMock).toHaveBeenCalledWith({ to: `/cards/${publicIdFor(1)}/invoices/2026/9` });
  });
});

describe("CardHubPage — KPIs e insights", () => {
  it("explica o limite disponível com o total e o percentual livre", async () => {
    mockApi();
    renderHub();
    const tile = await screen.findByTestId("kpi-available");
    expect(tile).toHaveTextContent("Limite disponível");
    expect(tile).toHaveTextContent("R$ 6.500,00");
    expect(tile).toHaveTextContent("de R$ 10.000,00 de limite total");
    expect(within(tile).getByRole("meter", { name: "Percentual do limite usado" })).toHaveAttribute("aria-valuenow", "35");
    expect(tile).toHaveTextContent("35% do limite usado");
    const committedTile = screen.getByTestId("kpi-committed");
    expect(committedTile).toHaveTextContent("Comprometido em parcelas");
    await waitFor(() => expect(committedTile).toHaveTextContent("R$ 11.500,00"));
    expect(committedTile).toHaveTextContent("2 ativas · até out/2027");
    expect(committedTile).toHaveTextContent("ver todas →");
  });

  it("não afirma o comprometido quando o saldo exato não foi provado", async () => {
    mockApi({ future: futureFixture({ remaining_balance: { complete: false, gross_amount: null, linked_refunds_amount: null, net_amount: null, series: [] } }) });
    renderHub();
    const tile = await screen.findByTestId("kpi-committed");
    await waitFor(() => expect(tile).toHaveTextContent("Saldo exato indisponível"));
    expect(tile).not.toHaveTextContent("R$ 0,00");
  });

  it("cartão acima do limite diz 'excedido' em dinheiro e o chip mostra o uso real", async () => {
    mockApi({ cards: [cardFixture({ available_limit: money("0.00"), used_limit: money("12500.00"), limit_usage_percent: 125 })] });
    renderHub();
    const tile = await screen.findByTestId("kpi-available");
    expect(tile).toHaveTextContent("Limite excedido");
    expect(tile).toHaveTextContent("R$ 0,00");
    expect(within(tile).getByTestId("limit-over")).toHaveTextContent("R$ 2.500,00 acima do limite");
    expect(tile).not.toHaveTextContent("Não calculado");
    expect(tile).toHaveTextContent("125% do limite usado");
    expect(await screen.findByTitle("Limite usado: 125% (acima do limite)")).toHaveTextContent("125%");
  });

  it("explica a ausência de limite sem representar desconhecido como zero", async () => {
    mockApi({ cards: [cardFixture({ credit_limit: null, available_limit: null, limit_usage_percent: null })] });
    renderHub();
    const tile = await screen.findByTestId("kpi-available");
    expect(tile).toHaveTextContent("Sem limite cadastrado");
    expect(tile).toHaveTextContent("Cadastre o limite do cartão");
    expect(within(tile).queryByRole("meter")).toBeNull();
  });

  it("permite editar o cartão selecionado e cadastrar o limite pelo próprio card", async () => {
    const patched = mockApi({ cards: [cardFixture({ credit_limit: null, available_limit: null, limit_usage_percent: null })] });
    renderHub();
    const user = userEvent.setup();
    const tile = await screen.findByTestId("kpi-available");
    await user.click(within(tile).getByRole("button", { name: "Definir limite" }));
    const dialog = screen.getByRole("dialog", { name: "Editar cartão" });
    expect(within(dialog).getByRole("textbox", { name: "Nome do cartão" })).toHaveValue("Azul");
    await user.clear(within(dialog).getByRole("textbox", { name: "Nome do cartão" }));
    await user.type(within(dialog).getByRole("textbox", { name: "Nome do cartão" }), "Azul Platinum");
    await user.type(within(dialog).getByRole("textbox", { name: /Limite total/ }), "5000,00");
    await user.click(within(dialog).getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(patched).toHaveLength(1));
    expect(patched[0].body).toMatchObject({ description: "Azul Platinum", credit_limit: 5000 });
    await waitFor(() => expect(screen.getByTestId("kpi-available")).toHaveTextContent("R$ 5.000,00"));
    expect(screen.queryByRole("dialog", { name: "Editar cartão" })).toBeNull();
  });

  it("abre a edição também pelo cabeçalho e preserva o formulário após erro", async () => {
    mockApi({ patch: "fail" });
    renderHub();
    const user = userEvent.setup();
    await screen.findByTestId("kpi-available");
    await user.click(screen.getByRole("button", { name: "Editar cartão" }));
    const dialog = screen.getByRole("dialog", { name: "Editar cartão" });
    await user.clear(within(dialog).getByRole("textbox", { name: "Nome do cartão" }));
    await user.type(within(dialog).getByRole("textbox", { name: "Nome do cartão" }), "Cartão editado");
    await user.click(within(dialog).getByRole("button", { name: "Salvar alterações" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    expect(within(dialog).getByRole("textbox", { name: "Nome do cartão" })).toHaveValue("Cartão editado");
  });

  it("exibe Score de saúde, Velocidade de gasto (do ciclo real) e Melhor dia", async () => {
    mockApi();
    renderHub();
    await screen.findByTestId("hub-current-invoice");

    // limite 10000, usado 3500 (35%), parcelas da fatura aberta: nenhuma => score 65; fechamento dia 15 => melhor dia 16
    expect(screen.getByText("Score de saúde")).toBeInTheDocument();
    expect(screen.getByText("65")).toBeInTheDocument();
    expect(screen.getByText("Regular")).toBeInTheDocument();
    expect(screen.getByText("Velocidade de gasto")).toBeInTheDocument();
    // hoje 04/10, fechamento dia 15: ciclo 15/09-15/10 (30 dias), 19 decorridos = 63%
    expect(screen.getByText(/Avançamos 63% do ciclo/)).toBeInTheDocument();
    expect(screen.getByTestId("pace-cycle-fill")).toHaveStyle({ background: T.blue });
    expect(screen.getByText(/81% do limite gasto/)).toBeInTheDocument();
    // 8129,51 / 19 * 30 = 12.836
    expect(screen.getByText(/Gasto acelerado/)).toHaveTextContent("12.836,00");
    expect(screen.getByText("Melhor dia para compras")).toBeInTheDocument();
    expect(screen.getByText("Dia 16")).toBeInTheDocument();
  });

  it("primeiro dia do ciclo ou fatura sem lançamentos: 'poucos dados', sem projeção inventada", async () => {
    mockApi({ current: "empty", history: { ...historyFixture(), monthly_data: [histRow(2026, 9, "paid", "6940.00", 58)] } });
    renderHub();
    await screen.findByTestId("hub-current-invoice");
    expect(screen.getByText(/Poucos dados ainda neste ciclo/)).toBeInTheDocument();
    expect(screen.queryByText(/Projeção/)).toBeNull();
  });

  it("fatura aberta ilegível: o score não é afirmado (sem parcelas, ele sairia inflado)", async () => {
    mockApi({ current: "fail" });
    renderHub();
    await screen.findByTestId("hub-current-invoice");
    expect(screen.getByText("Sem dados ainda")).toBeInTheDocument();
    expect(screen.queryByText("Regular")).toBeNull();
  });

  it("só mostra Insights quando o backend os entrega, com o texto dele", async () => {
    mockApi({ future: futureFixture({ insights: [{ type: "limit_warning", icon: "warning", message: "Dezembro usa 82% do limite." }] }) });
    renderHub();
    await screen.findByTestId("hub-current-invoice");
    expect(screen.getByTestId("insights-list")).toHaveTextContent("Dezembro usa 82% do limite.");
  });

  it("omite a seção de Insights quando não há dado", async () => {
    mockApi();
    renderHub();
    await screen.findByTestId("hub-current-invoice");
    expect(screen.queryByText(/Insights/)).toBeNull();
  });
});

describe("CardHubPage — anotação do cartão", () => {
  it("lê a anotação existente e salva via PATCH com {notes}", async () => {
    const patched = mockApi();
    const user = userEvent.setup();
    renderHub();
    await screen.findByTestId("hub-current-invoice");

    await user.click(screen.getByTestId("card-notes-open"));
    const textarea = screen.getByTestId("card-notes-textarea");
    expect(textarea).toHaveValue("Pedir aumento de limite em dezembro.");

    await user.clear(textarea);
    await user.type(textarea, "Trocar para o plano black");
    await user.click(screen.getByTestId("card-notes-save"));

    await waitFor(() => expect(patched).toHaveLength(1));
    expect(patched[0].body).toEqual({ notes: "Trocar para o plano black" });
    expect(patched[0].url.searchParams.get("organization_id")).toBe(ORG);
    await waitFor(() => expect(screen.queryByTestId("card-notes-textarea")).toBeNull());

    await user.click(screen.getByTestId("card-notes-open"));
    expect(screen.getByTestId("card-notes-textarea")).toHaveValue("Trocar para o plano black");
  });

  it("apagar o texto envia string vazia (limpa a anotação)", async () => {
    const patched = mockApi();
    const user = userEvent.setup();
    renderHub();
    await screen.findByTestId("hub-current-invoice");

    await user.click(screen.getByTestId("card-notes-open"));
    await user.clear(screen.getByTestId("card-notes-textarea"));
    await user.click(screen.getByTestId("card-notes-save"));
    await waitFor(() => expect(patched).toHaveLength(1));
    expect(patched[0].body).toEqual({ notes: "" });
  });

  it("se o salvamento falha, mostra o erro e NÃO apaga o texto digitado", async () => {
    mockApi({ patch: "fail" });
    const user = userEvent.setup();
    renderHub();
    await screen.findByTestId("hub-current-invoice");

    await user.click(screen.getByTestId("card-notes-open"));
    const textarea = screen.getByTestId("card-notes-textarea");
    await user.clear(textarea);
    await user.type(textarea, "texto que não pode se perder");
    await user.click(screen.getByTestId("card-notes-save"));

    expect(await screen.findByTestId("card-notes-error")).toBeInTheDocument();
    expect(screen.getByTestId("card-notes-textarea")).toHaveValue("texto que não pode se perder");
  });
});


const countRequests = () => {
  const seen = [];
  const onStart = ({ request }) => {
    const url = new URL(request.url);
    if (url.pathname.includes("/credit-cards")) seen.push(`${request.method} ${url.pathname.replace(/\/credit-cards\/\d+/, "/credit-cards/:id")}`);
  };
  server.events.on("request:start", onStart);
  return { seen, stop: () => server.events.removeListener("request:start", onStart) };
};

describe("CardHubPage — navegação e atualização", () => {
  it("seleciona pelo URL e restaura o cartão quando o histórico volta", async () => {
    mockApi({ cards: [cardFixture(), cardFixture({ id: 2, last4: "4420", description: "Roxo" })] });
    searchMock.value = { view: "new", card: publicIdFor(2) };
    const user = userEvent.setup();
    const view = renderHub();
    await waitFor(() => expect(screen.getByText("Cartão selecionado:")).toHaveTextContent("Roxo"));
    await user.click(screen.getByText("Azul"));
    const arg = navigateMock.mock.calls.at(-1)[0];
    expect(arg.to).toBe("/cards");
    expect(arg.search({ view: "new", card: publicIdFor(2) })).toEqual({ view: "new", card: publicIdFor(1) });
    searchMock.value = { view: "new", card: publicIdFor(1) };
    view.rerender(<CardHubPage organizationId={ORG} dataMode="live" onNewItem={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("Cartão selecionado:")).toHaveTextContent("Azul"));
    searchMock.value = { view: "new", card: publicIdFor(2) };
    view.rerender(<CardHubPage organizationId={ORG} dataMode="live" onNewItem={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("Cartão selecionado:")).toHaveTextContent("Roxo"));
  });

  it("não oferece mais o link para a tela anterior", async () => {
    mockApi();
    renderHub();
    await screen.findByTestId("hub-current-invoice");

    expect(screen.queryByTestId("classic-view-link")).toBeNull();
  });

  it("quando a lista de cartões falha, oferece tentar de novo", async () => {
    mockApi({ cards: "fail" });
    renderHub();
    expect(await screen.findByTestId("hub-error-retry")).toBeInTheDocument();
  });

  it("convida a cadastrar o primeiro cartão", async () => {
    mockApi({ cards: [] });
    renderHub();
    expect(await screen.findByText(/ainda não cadastrou nenhum cartão/i)).toBeInTheDocument();
  });

  it("o refresh mantém o diálogo de anotação aberto e o rascunho digitado", async () => {
    mockApi();
    const user = userEvent.setup();
    const { rerender } = renderHub({ transactionsRefreshToken: 0 });
    await screen.findByTestId("hub-current-invoice");

    await user.click(screen.getByTestId("card-notes-open"));
    await user.clear(screen.getByTestId("card-notes-textarea"));
    await user.type(screen.getByTestId("card-notes-textarea"), "rascunho não salvo");

    const currentBefore = screen.getByTestId("hub-current-invoice");
    const counter = countRequests();
    rerender(<CardHubPage organizationId={ORG} dataMode="live" onNewItem={vi.fn()} transactionsRefreshToken={1} />);
    await waitFor(() => expect(counter.seen).toHaveLength(5));
    await new Promise((r) => setTimeout(r, 100));
    counter.stop();

    expect(screen.getByTestId("card-notes-textarea")).toHaveValue("rascunho não salvo");
    expect(screen.queryByText(/Carregando seus cartões/)).toBeNull();
    expect(screen.getByTestId("hub-current-invoice")).toBe(currentBefore);
    // um refresh = exatamente as 4 chamadas do Hub mais a das faturas vencidas, sem duplicar
    expect(counter.seen.slice().sort()).toEqual([
      "GET /v1/credit-cards",
      "GET /v1/credit-cards/:id/future-commitments",
      "GET /v1/credit-cards/:id/invoices/current",
      "GET /v1/credit-cards/:id/invoices/history",
      "GET /v1/credit-cards/overdue-invoices",
    ]);
  });

  it("refetch que falha com 500 mantém cartões e faturas e avisa discretamente", async () => {
    mockApi();
    const { rerender } = renderHub({ transactionsRefreshToken: 0 });
    await screen.findByTestId("hub-current-invoice");

    mockApi({ cards: "fail", history: "fail", current: "fail" });
    rerender(<CardHubPage organizationId={ORG} dataMode="live" onNewItem={vi.fn()} transactionsRefreshToken={1} />);

    expect(await screen.findByText(/Mostrando os dados anteriores/)).toBeInTheDocument();
    expect(screen.getByTestId("hub-current-invoice")).toHaveAttribute("data-status", "open");
    expect(screen.getByText("Cartão selecionado:")).toHaveTextContent("Azul");
  });
});

describe("CardHubPage — barra do topo", () => {
  it("mobile: título e o menu ⋮ ficam na mesma linha, sem '+' no topo (decisão 12); as ações moram no menu", async () => {
    mockApi();
    const user = userEvent.setup();
    renderHub({ isMobile: true });
    await screen.findByTestId("hub-current-invoice");
    const more = screen.getByTestId("card-hub-more");
    expect(screen.queryByRole("button", { name: "Novo item" })).toBeNull();
    expect(more.parentElement.parentElement).toHaveTextContent("Meus");
    expect(more.parentElement.parentElement.style.flexWrap).toBe("nowrap");
    for (const name of ["Editar cartão", "Parcelas & Compromissos", "Anotações"]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
    await user.click(more);
    expect(screen.getAllByRole("menuitem").map((entry) => entry.textContent)).toEqual(
      expect.arrayContaining(["Novo item", "Novo cartão", "Editar cartão", "Parcelas & Compromissos", "Anotações"]),
    );
    await user.click(screen.getByRole("menuitem", { name: "Parcelas & Compromissos" }));
    expect(navigateMock).toHaveBeenCalledWith({ to: "/cards/$cardId/commitments", params: { cardId: publicIdFor(1) } });
  });

  it("mobile: Anotações abre pelo menu", async () => {
    mockApi();
    const user = userEvent.setup();
    renderHub({ isMobile: true });
    await screen.findByTestId("hub-current-invoice");
    await user.click(screen.getByTestId("card-hub-more"));
    await user.click(screen.getByTestId("card-notes-open"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("desktop mantém os botões com texto", async () => {
    mockApi();
    renderHub({ isMobile: false });
    await screen.findByTestId("hub-current-invoice");
    expect(screen.queryByTestId("card-hub-more")).toBeNull();
    for (const name of ["Editar cartão", "Parcelas & Compromissos", "Anotações", "Novo item"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
  });
});

describe("CardHubPage — topo do celular sem '+' (decisão 12)", () => {
  it("390: nenhum botão '+' no topo e o '⋯' da página tem alvo de 44×44", async () => {
    mockApi();
    renderHub({ isMobile: true });
    const more = await screen.findByTestId("card-hub-more");
    expect(more.style.width).toBe("44px");
    expect(more.style.height).toBe("44px");
    const row = more.parentElement.parentElement;
    expect(within(row).queryByRole("button", { name: /novo item|\+/i })).toBeNull();
    expect(row.querySelector("svg.lucide-plus")).toBeNull();
  });

  it("a tela registra as ações no '⋯' do topo, na ordem: Novo item, Novo cartão, Editar, Parcelas, Anotações", async () => {
    mockApi();
    const user = userEvent.setup();
    const onNewItem = vi.fn();
    function ShellWithSpy() {
      const chrome = useMobileChromeStore();
      return (
        <MobileChromeContext.Provider value={chrome.api}>
          <MobileTopBar config={{ kind: "inner", title: "Cartões", back: null }} scrollEl={null} menuActions={chrome.menu} />
          <CardHubPage organizationId={ORG} dataMode="live" isMobile onNewItem={onNewItem} />
        </MobileChromeContext.Provider>
      );
    }
    render(<ShellWithSpy />);
    await screen.findByTestId("hub-current-invoice");
    const bar = screen.getByTestId("mobile-top-bar");
    const trigger = within(bar).getByRole("button", { name: "Mais ações" });
    expect(trigger.style.width).toBe("44px");
    expect(trigger.style.height).toBe("44px");
    await user.click(trigger);
    expect(within(bar).getAllByRole("menuitem").map((m) => m.textContent)).toEqual(["Novo item", "Novo cartão", "Editar cartão", "Parcelas & Compromissos", "Anotações"]);
    await user.click(within(bar).getByRole("menuitem", { name: "Novo item" }));
    expect(onNewItem).toHaveBeenCalledWith(1);
  });

  it("390: exatamente UM menu '⋯' no topo por vez (44×44), com 'Novo item' e as ações de sempre; ao rolar ele passa para a barra", async () => {
    mockApi();
    function Shell() {
      const chrome = useMobileChromeStore();
      const [el, setEl] = React.useState(null);
      return (
        <MobileChromeContext.Provider value={chrome.api}>
          <MobileTopBar config={{ kind: "main", title: "Cartões" }} scrollEl={el} menuActions={chrome.menu} />
          <main ref={setEl} data-testid="shell-main"><CardHubPage organizationId={ORG} dataMode="live" isMobile onNewItem={vi.fn()} /></main>
        </MobileChromeContext.Provider>
      );
    }
    const user = userEvent.setup();
    render(<Shell />);
    await screen.findByTestId("hub-current-invoice");
    const menus = () => screen.getAllByRole("button", { name: /Mais ações/ });
    expect(menus()).toHaveLength(1);
    expect(menus()[0]).toBe(screen.getByTestId("card-hub-more"));
    expect(menus()[0].style.width).toBe("44px");
    expect(menus()[0].style.height).toBe("44px");
    // Rolou além da barra compacta: o da página sai e o da barra entra, ainda um só.
    const main = screen.getByTestId("shell-main");
    main.scrollTop = 120;
    fireEvent.scroll(main);
    await waitFor(() => expect(screen.queryByTestId("card-hub-more")).toBeNull());
    expect(menus()).toHaveLength(1);
    expect(menus()[0].style.width).toBe("44px");
    await user.click(menus()[0]);
    expect(screen.getAllByRole("menuitem").map((m) => m.textContent)).toEqual(["Novo item", "Novo cartão", "Editar cartão", "Parcelas & Compromissos", "Anotações"]);
  });

  it("no computador o topo do chrome não existe e os botões com texto continuam", async () => {
    mockApi();
    renderHub({ isMobile: false });
    await screen.findByTestId("hub-current-invoice");
    expect(screen.queryByTestId("mobile-top-bar")).toBeNull();
    expect(screen.getByRole("button", { name: "Novo item" })).toBeInTheDocument();
  });
});

describe("CardHubPage — insights no menu do mobile", () => {
  it("o ⋮ acende um ponto quando há insights e o menu os lista", async () => {
    mockApi({ future: futureFixture({ insights: [{ type: "limit_warning", icon: "warning", message: "Dezembro usa 82% do limite." }] }) });
    renderHub({ isMobile: true });
    await screen.findByTestId("hub-current-invoice");
    expect(await screen.findByTestId("kebab-dot")).toBeInTheDocument();
  });

  it("sem insights o ⋮ não acende", async () => {
    mockApi();
    renderHub({ isMobile: true });
    await screen.findByTestId("hub-current-invoice");
    expect(screen.queryByTestId("kebab-dot")).toBeNull();
  });
});

describe("CardHubPage — faturas vencidas", () => {
  it("avisa ao abrir, com o total, sem precisar abrir nenhuma fatura, e leva à mais atrasada", async () => {
    mockApi({ overdue: overdueFixture() });
    renderHub();
    const row = await screen.findByTestId("insight-overdue_invoices");
    expect(row).toHaveTextContent("Você tem 2 faturas vencidas — R$ 1.350,00");
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(row);
    expect(navigateMock).toHaveBeenCalledWith({ to: `/cards/${publicIdFor(1)}/invoices/2026/7` });
  });

  it("uma fatura só fica no singular", async () => {
    mockApi({ overdue: overdueFixture({ count: 1, total_amount: money("1000.00"), by_currency: [money("1000.00")], items: overdueFixture().items.slice(0, 1) }) });
    renderHub();
    expect(await screen.findByTestId("insight-overdue_invoices")).toHaveTextContent("Você tem 1 fatura vencida — R$ 1.000,00");
  });

  it("com duas moedas mostra a quebra e nunca soma", async () => {
    mockApi({ overdue: overdueFixture({ total_amount: null, by_currency: [money("100.00"), money("20.00", "EUR")] }) });
    renderHub();
    const text = (await screen.findByTestId("insight-overdue_invoices")).textContent.replace(/\s/g, " ");
    expect(text).toBe("Você tem 2 faturas vencidas — R$ 100,00 + € 20,00Já paguei? Abrir a fatura mais atrasada →");
  });

  it("sem faturas vencidas não há insight", async () => {
    mockApi();
    renderHub();
    await screen.findByTestId("hub-current-invoice");
    expect(screen.queryByTestId("insight-overdue_invoices")).toBeNull();
    expect(screen.queryByTestId("insights-list")).toBeNull();
  });

  it("se a chamada falha, a tela segue sem o aviso", async () => {
    mockApi({ overdue: "fail" });
    renderHub();
    await screen.findByTestId("hub-current-invoice");
    expect(screen.queryByTestId("insight-overdue_invoices")).toBeNull();
  });

  it("no mobile acende o ponto do ⋮ e o aviso está em Insights", async () => {
    mockApi({ overdue: overdueFixture() });
    renderHub({ isMobile: true });
    await screen.findByTestId("hub-current-invoice");
    expect(await screen.findByTestId("kebab-dot")).toBeInTheDocument();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(screen.getByTestId("card-hub-more"));
    await user.click(await screen.findByRole("menuitem", { name: /Insights/ }));
    await user.click(await screen.findByTestId("insight-overdue_invoices"));
    expect(navigateMock).toHaveBeenCalledWith({ to: `/cards/${publicIdFor(1)}/invoices/2026/7` });
  });

  it("o selo troca Fechada por Vencida só quando o servidor afirma o atraso", async () => {
    const history = historyFixture();
    history.monthly_data[1] = { ...history.monthly_data[1], is_overdue: true };
    history.monthly_data[0] = { ...history.monthly_data[0], is_overdue: true };
    mockApi({ history });
    renderHub();
    await screen.findByTestId("hub-current-invoice");
    const labels = within(otherRows()).getAllByTestId("invoice-status").map((el) => el.textContent);
    expect(labels).toContain("Vencida");
    expect(labels).toContain("Paga");
    expect(labels).not.toContain("Fechada");
  });
});

describe("CardHubPage — faturas vencidas: falha ao atualizar", () => {
  it("se a atualização falha depois de uma resposta boa, o aviso some em vez de repetir dívida velha", async () => {
    mockApi({ overdue: overdueFixture() });
    const { rerender } = renderHub({ transactionsRefreshToken: 0 });
    expect(await screen.findByTestId("insight-overdue_invoices")).toBeInTheDocument();
    mockApi({ overdue: "fail" });
    rerender(<CardHubPage organizationId={ORG} dataMode="live" onNewItem={vi.fn()} transactionsRefreshToken={1} />);
    await waitFor(() => expect(screen.queryByTestId("insight-overdue_invoices")).toBeNull());
  });
});

describe("/cards?new=card (o convite do card de faturas da Visão Geral)", () => {
  const dialogOpen = () => screen.queryByPlaceholderText("1234");
  const lastNav = () => navigateMock.mock.calls.at(-1)?.[0];

  it("abrir (ou recarregar) com ?new=card abre o diálogo de novo cartão; fechar tira só o parâmetro, com replace", async () => {
    mockApi();
    searchMock.value = { new: "card" };
    const user = userEvent.setup();
    renderHub();
    await waitFor(() => expect(dialogOpen()).not.toBeNull());
    await user.click(screen.getByRole("button", { name: "Fechar" }));
    expect(dialogOpen()).toBeNull();
    expect(lastNav().to).toBe("/cards");
    expect(lastNav().replace).toBe(true);
    expect(lastNav().search({ new: "card", fc_q: "x" })).toEqual({ fc_q: "x" });
  });

  it("sem cartão nenhum o diálogo também abre pelo endereço", async () => {
    mockApi({ cards: [] });
    searchMock.value = { new: "card" };
    renderHub();
    await waitFor(() => expect(dialogOpen()).not.toBeNull());
  });

  it("o voltar do navegador (o parâmetro some) fecha o diálogo; sem o parâmetro nada abre sozinho", async () => {
    mockApi();
    renderHub();
    await screen.findByTestId("hub-current-invoice");
    expect(dialogOpen()).toBeNull();
    cleanup();
    searchMock.value = { new: "card" };
    const view = renderHub();
    await waitFor(() => expect(dialogOpen()).not.toBeNull());
    searchMock.value = {};
    view.rerender(<CardHubPage organizationId={ORG} dataMode="live" onNewItem={vi.fn()} />);
    await waitFor(() => expect(dialogOpen()).toBeNull());
    expect(navigateMock).not.toHaveBeenCalled();
  });

  const NO_CARD_READ = { status: "ready", entries: [], rows: [], failedCards: 0, failed: [], cardCount: 0 };

  it("salvar o cartão novo troca o endereço por replace, sem levar o ?new junto, e apaga a leitura guardada de 'sem cartão' das faturas", async () => {
    clearDashboardCache();
    writeCachedInvoices(ORG, "2026-10-04", NO_CARD_READ, 0, ORG);
    expect(readCachedInvoices(ORG, "2026-10-04", 0)).not.toBeNull();
    mockApi();
    searchMock.value = { new: "card" };
    const user = userEvent.setup();
    renderHub();
    await waitFor(() => expect(dialogOpen()).not.toBeNull());
    await fillCardForm(user);
    await user.click(screen.getByRole("button", { name: "Adicionar cartão" }));
    await waitFor(() => expect(navigateMock).toHaveBeenCalled());
    expect(lastNav().replace).toBe(true);
    const next = lastNav().search({ new: "card" });
    expect(next).not.toHaveProperty("new");
    expect(next).toMatchObject({ view: "new" });
    // A Visão Geral não pode voltar mostrando "Nenhum cartão cadastrado" a partir da leitura de antes do cartão.
    expect(readCachedInvoices(ORG, "2026-10-04", 0)).toBeNull();
  });

  it("fechar sem salvar não mexe na leitura guardada das faturas", async () => {
    clearDashboardCache();
    writeCachedInvoices(ORG, "2026-10-04", NO_CARD_READ, 0, ORG);
    mockApi();
    searchMock.value = { new: "card" };
    const user = userEvent.setup();
    renderHub();
    await waitFor(() => expect(dialogOpen()).not.toBeNull());
    await user.click(screen.getByRole("button", { name: "Fechar" }));
    expect(readCachedInvoices(ORG, "2026-10-04", 0)).not.toBeNull();
  });
});
