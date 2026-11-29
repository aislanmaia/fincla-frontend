/** @vitest-environment jsdom */

import React from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { setupServer } from "msw/node";
import { DashboardPage } from "../DashboardPage.jsx";
import { FinclaPageContext } from "../../routing/finclaPageContext.jsx";
import {
  FAKE_TODAY,
  apiAccountBalance,
  apiCategory,
  apiTransaction,
  balanceSummary,
  dashboardApi,
  defaultSummary,
} from "../../../test/fakeDashboardApi.js";

/**
 * Duas moedas na Visão Geral (decisão do Owner, 28/11; ADR-0001 da API): Entrou/Saiu com duas
 * moedas é DEFEITO. Um total convertido só aparece com RECIBO (a cotação e a data que o
 * produziram); sem cotação o total é nulo e a tela mostra as moedas lado a lado — nunca zero,
 * nunca só a fatia da moeda base. O Saldo total segue por moeda, sem soma.
 *
 * API dublada pela rede (MSW), hook de dados REAL. Relógio: 15/04/2026, dia 15 de 30; com renda de
 * R$ 4.800 o previsto até hoje é R$ 2.400. O dólar vale R$ 5,50 em 14/04.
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

const norm = (el) => el.textContent.replace(/\s+/g, " ").trim();
const money = (amount, currency) => ({ amount: amount.toFixed(2), currency });
const RECIBO = "Convertido com 1 USD = R$ 5,50 (14/04)";

/** Despesas: R$ 3.136 + US$ 200 (= R$ 4.236 a 5,50). Receitas: R$ 4.800 + US$ 800 (= R$ 9.200). */
const CONSOLIDATION = { target_currency: "BRL", rates: [{ base: "USD", quote: "BRL", rate: "5.5000000000", quoted_on: "2026-04-14" }], unavailable: null };
const SEM_COTACAO = { target_currency: "BRL", rates: [], unavailable: "USD/BRL: sem cotação" };
const BY_MOEDA = [
  { currency: "BRL", total_transactions: 7, total_income: money(4800, "BRL"), total_expenses: money(3136, "BRL"), total_refunds: money(0, "BRL"), balance: money(1664, "BRL") },
  { currency: "USD", total_transactions: 3, total_income: money(800, "USD"), total_expenses: money(200, "USD"), total_refunds: money(0, "USD"), balance: money(600, "USD") },
];
const CONVERTIDO = { ...defaultSummary(), total_income: 9200, total_expenses: 4236, total_refunds: 0, balance: 4964, total_transactions: 10, result_by_currency: BY_MOEDA };
const NULO = { ...defaultSummary(), total_income: null, total_expenses: null, total_refunds: null, balance: null, total_transactions: 10, result_by_currency: BY_MOEDA };

const TRANSACOES = [
  apiTransaction({ id: "t1", description: "Supermercado", value: 3136, currency: "BRL", date: "2026-04-10", category: "Mercado", tags: { categoria: [{ id: 1, name: "Mercado", color: "#EF4444" }] } }),
  apiTransaction({ id: "t2", description: "Hotel NY", value: 200, currency: "USD", date: "2026-04-12", category: "Viagem", tags: { categoria: [{ id: 2, name: "Viagem", color: "#3B82F6" }] } }),
];

function serve(overrides = {}) {
  api = dashboardApi({
    summary: CONVERTIDO,
    consolidation: CONSOLIDATION,
    balanceSummary: balanceSummary(4000),
    orgBalances: {
      as_of: "2026-04-15T12:00:00",
      total: money(4000, "BRL"),
      accounts: [
        apiAccountBalance({ id: "a0", name: "Conta corrente", balance: 4000, currency: "BRL" }),
        apiAccountBalance({ id: "a1", name: "Conta em dólar", balance: 1800, currency: "USD" }),
      ],
    },
    accounts: [
      { id: "a0", name: "Conta corrente", type: "checking", institution: "Banco", include_in_total: true },
      { id: "a1", name: "Conta em dólar", type: "checking", institution: "Banco", include_in_total: true },
    ],
    transactions: TRANSACOES,
    categories: [apiCategory({ id: 1, name: "Mercado", total: 3136 }), apiCategory({ id: 2, name: "Viagem", total: 1100 })],
    ...overrides,
  });
  server.resetHandlers(...api.handlers);
}

async function renderDash(props = {}) {
  render(
    <FinclaPageContext.Provider value={{ pages: {}, user: { first_name: "Rafael" } }}>
      <DashboardPage onNav={vi.fn()} stateCtrl={{ mounted: true, isMobile: false }} dataMode="live" organizationId="org-two-currencies" declaredMonthlyIncome={4800} onNewTx={vi.fn()} {...props} />
    </FinclaPageContext.Provider>,
  );
  await screen.findByTestId("overview-entrou");
  await waitFor(() => expect(screen.queryByText("Carregando resumo…")).toBeNull());
  await waitFor(() => expect(api.calls.alerts.length).toBeGreaterThan(0));
  await new Promise((r) => setTimeout(r, 30));
}

describe("duas moedas COM cotação: o total convertido leva o recibo", () => {
  it("Entrou, Saiu e Resultado na moeda base, e o recibo (cotação e data) logo abaixo", async () => {
    serve();
    await renderDash();
    await waitFor(() => expect(screen.getByTestId("overview-entrou")).toHaveTextContent("R$ 9.200,00"));
    expect(screen.getByTestId("overview-saiu")).toHaveTextContent("R$ 4.236,00");
    expect(screen.getByTestId("overview-resultado")).toHaveTextContent("+R$ 4.964,00");
    expect(screen.getByTestId("overview-receipt")).toHaveTextContent(RECIBO);
  });

  it("a barra 'da sua renda' mostra o gasto convertido e o recibo está na mesma coluna", async () => {
    serve();
    await renderDash();
    await waitFor(() => expect(screen.getByTestId("overview-income-text")).toHaveTextContent("R$ 4.236,00 de R$ 4.800,00 da sua renda"));
    expect(within(screen.getByTestId("overview-card-right-column")).getByTestId("overview-receipt")).toHaveTextContent(RECIBO);
  });

  it("a frase do topo, que sai do gasto convertido, leva o recibo", async () => {
    serve();
    await renderDash();
    const statement = await screen.findByTestId("overview-statement");
    // R$ 4.236 contra o previsto de R$ 2.400 até hoje.
    expect(statement).toHaveTextContent("Você gastou R$ 1.836 a mais que o previsto até hoje.");
    expect(screen.getByTestId("overview-statement-receipt")).toHaveTextContent(RECIBO);
  });

  it("o Saldo total continua por moeda, sem soma, e sem recibo (nada foi convertido ali)", async () => {
    serve();
    await renderDash();
    expect(screen.getByTestId("overview-balance-BRL")).toHaveTextContent("R$ 4.000,00");
    expect(screen.getByTestId("overview-balance-USD")).toHaveTextContent("US$ 1.800,00");
    expect(screen.getByTestId("dashboard-headline-saldo-conta")).not.toHaveTextContent("Convertido");
  });

  it("o ritmo, que desenha o gasto convertido, leva o recibo", async () => {
    serve();
    await renderDash();
    await waitFor(() => expect(screen.getByTestId("rhythm-receipt")).toHaveTextContent(RECIBO));
  });

  it("'Para onde foi': a categoria somada de duas moedas leva o recibo", async () => {
    serve();
    await renderDash();
    const rows = await screen.findAllByTestId("where-row");
    expect(rows.map(norm)).toEqual(expect.arrayContaining([expect.stringContaining("Viagem")]));
    expect(screen.getByTestId("where-receipt")).toHaveTextContent(RECIBO);
  });

  it("o detalhe do ritmo (previsão e diferença) leva o recibo", async () => {
    serve({ alerts: [] });
    await renderDash();
    const line = screen.getAllByTestId("alerts-line").find((l) => norm(l).includes("Gastou"));
    fireEvent.click(line);
    const detail = await screen.findByTestId("alert-detail");
    expect(within(detail).getByTestId("alert-forecast")).toHaveTextContent("R$ 8.472");
    expect(within(detail).getByTestId("alert-receipt")).toHaveTextContent(RECIBO);
  });
});

describe("organização de uma moeda só: nada de recibo", () => {
  it("sem cotação usada (rates vazio), nenhum recibo em lugar nenhum", async () => {
    serve({
      summary: { ...defaultSummary(), total_income: 5000, total_expenses: 1000, balance: 4000, total_transactions: 2 },
      consolidation: { target_currency: "BRL", rates: [], unavailable: null },
      transactions: [apiTransaction({ id: "t1", description: "Mercado", value: 1000, currency: "BRL", date: "2026-04-10", category: "Mercado" })],
      categories: [apiCategory({ id: 1, name: "Mercado", total: 1000 })],
    });
    await renderDash();
    await waitFor(() => expect(screen.getByTestId("overview-saiu")).toHaveTextContent("R$ 1.000,00"));
    expect(screen.queryByTestId("overview-receipt")).toBeNull();
    expect(screen.queryByTestId("overview-statement-receipt")).toBeNull();
    expect(screen.queryByTestId("rhythm-receipt")).toBeNull();
    expect(screen.queryByTestId("where-receipt")).toBeNull();
  });
});

describe("duas moedas SEM cotação: moedas lado a lado, nunca zero nem só a base", () => {
  it("Entrou, Saiu e Resultado escrevem 'R$ X + US$ Y' e nenhum R$ 0,00", async () => {
    serve({ summary: NULO, consolidation: SEM_COTACAO });
    await renderDash();
    await waitFor(() => expect(screen.getByTestId("overview-entrou")).toHaveTextContent("R$ 4.800,00 + US$ 800,00"));
    expect(screen.getByTestId("overview-saiu")).toHaveTextContent("R$ 3.136,00 + US$ 200,00");
    expect(screen.getByTestId("overview-resultado")).toHaveTextContent("R$ 1.664,00 + US$ 600,00");
    const card = screen.getByTestId("dashboard-main-card");
    expect(card).not.toHaveTextContent("R$ 0,00");
    // Nem só a fatia da base como se fosse o total.
    expect(screen.getByTestId("overview-saiu").textContent).not.toMatch(/^R\$ 3\.136,00$/);
    expect(screen.queryByTestId("overview-receipt")).toBeNull();
    expect(screen.getByTestId("overview-split-note")).toHaveTextContent("Não deu para converter as moedas agora");
  });

  it("a barra 'da sua renda' escreve o gasto por moeda, sem encher a barra", async () => {
    serve({ summary: NULO, consolidation: SEM_COTACAO });
    await renderDash();
    await waitFor(() => expect(screen.getByTestId("overview-income-text")).toHaveTextContent("R$ 3.136,00 + US$ 200,00 de R$ 4.800,00 da sua renda"));
    expect(screen.getByTestId("overview-income-fill").style.width).toBe("0%");
  });

  it("a frase do topo não afirma um ritmo que não dá para medir", async () => {
    serve({ summary: NULO, consolidation: SEM_COTACAO });
    await renderDash();
    await waitFor(() => expect(screen.getByTestId("overview-entrou")).toHaveTextContent("US$ 800,00"));
    expect(screen.queryByTestId("overview-statement")?.textContent ?? "").not.toMatch(/a mais|a menos/);
    expect(screen.queryByTestId("overview-statement-receipt")).toBeNull();
  });

  it("o ritmo diz por que não desenha e mostra o gasto por moeda", async () => {
    serve({ summary: NULO, consolidation: SEM_COTACAO });
    await renderDash();
    const note = await screen.findByTestId("rhythm-split");
    expect(note).toHaveTextContent("R$ 3.136,00 + US$ 200,00");
    expect(screen.queryByTestId("rhythm-receipt")).toBeNull();
  });

  it("'Para onde foi': o total do período é por moeda e a categoria mista fica lado a lado", async () => {
    serve({ summary: NULO, consolidation: SEM_COTACAO, categories: [apiCategory({ id: 1, name: "Mercado", total: null }), apiCategory({ id: 2, name: "Viagem", total: null })] });
    await renderDash();
    const total = await screen.findByTestId("where-total");
    expect(total).toHaveTextContent("R$ 3.136,00 + US$ 200,00 no mês");
    expect(total).not.toHaveTextContent("R$ 3.136,00 no mês");
    expect(screen.queryByTestId("where-receipt")).toBeNull();
  });
});

/* Origem do recibo: cada superfície leva a cotação que PRODUZIU o número dela. */
describe("a origem do recibo (r1 da revisão)", () => {
  const RATE = (base, rate, day) => ({ base, quote: "BRL", rate, quoted_on: day });
  const cons = (...rates) => ({ target_currency: "BRL", rates, unavailable: null });

  it("categorias somadas das transações usam a cotação do resumo, não a do by-category", async () => {
    serve({
      consolidation: cons(RATE("USD", "5.5000000000", "2026-04-14")),
      categoriesConsolidation: cons(RATE("USD", "5.6000000000", "2026-04-13")),
    });
    await renderDash();
    const receipt = await screen.findByTestId("where-receipt");
    expect(receipt).toHaveTextContent("1 USD = R$ 5,50 (14/04)");
    expect(receipt).not.toHaveTextContent("5,60");
  });

  it("categorias que vêm só do by-category (sem transações carregadas) usam a cotação DELE e contam como convertidas", async () => {
    serve({
      transactions: [],
      consolidation: cons(RATE("USD", "5.5000000000", "2026-04-14")),
      categoriesConsolidation: cons(RATE("USD", "5.6000000000", "2026-04-13")),
    });
    await renderDash();
    const receipt = await screen.findByTestId("where-receipt");
    expect(receipt).toHaveTextContent("1 USD = R$ 5,60 (13/04)");
    expect(receipt).not.toHaveTextContent("5,50");
  });

  it("by-category sem cotação usada (rates vazio): nenhum recibo em 'Para onde foi'", async () => {
    serve({ transactions: [], categoriesConsolidation: cons() });
    await renderDash();
    await screen.findAllByTestId("where-row");
    expect(screen.queryByTestId("where-receipt")).toBeNull();
  });

  it("frase, ritmo e detalhe só citam o par de moedas que entrou nas DESPESAS; Entrou cita todos", async () => {
    const EUR_INCOME = { currency: "EUR", total_transactions: 1, total_income: money(100, "EUR"), total_expenses: money(0, "EUR"), total_refunds: money(0, "EUR"), balance: money(100, "EUR") };
    serve({
      consolidation: cons(RATE("USD", "5.5000000000", "2026-04-14"), RATE("EUR", "6.2000000000", "2026-04-14")),
      summary: { ...CONVERTIDO, result_by_currency: [...BY_MOEDA, EUR_INCOME] },
    });
    await renderDash();
    const statement = await screen.findByTestId("overview-statement-receipt");
    expect(statement).toHaveTextContent("1 USD = R$ 5,50 (14/04)");
    expect(statement).not.toHaveTextContent("EUR");
    expect(screen.getByTestId("rhythm-receipt")).not.toHaveTextContent("EUR");
    expect(screen.getByTestId("where-receipt")).not.toHaveTextContent("EUR");
    // O recibo do card cobre Entrou, que também converteu o euro.
    expect(screen.getByTestId("overview-receipt")).toHaveTextContent("1 EUR = R$ 6,20");
    fireEvent.click(screen.getAllByTestId("alerts-line").find((l) => norm(l).includes("Gastou")));
    expect(within(await screen.findByTestId("alert-detail")).getByTestId("alert-receipt")).not.toHaveTextContent("EUR");
  });

  it("'Para onde foi' leva o recibo também dentro da gaveta de detalhes", async () => {
    serve();
    await renderDash();
    fireEvent.click(await screen.findByRole("button", { name: "Detalhes" }));
    expect(await screen.findByTestId("where-details-receipt")).toHaveTextContent(RECIBO);
  });
});

describe("sem cotação: tom neutro, nada afirmado", () => {
  it("card neutro, barra sem tom e ritmo sem gráfico nem tom", async () => {
    serve({ summary: NULO, consolidation: SEM_COTACAO });
    await renderDash();
    await waitFor(() => expect(screen.getByTestId("overview-entrou")).toHaveTextContent("US$ 800,00"));
    expect(screen.getByTestId("dashboard-main-card")).toHaveAttribute("data-tone", "neutral");
    expect(screen.queryByTestId("overview-verdict")).toBeNull();
    expect(screen.getByTestId("overview-income-fill")).toHaveAttribute("data-tone", "none");
    expect(screen.queryByTestId("rhythm-chart")).toBeNull();
    expect(screen.getByTestId("rhythm-split")).toHaveAttribute("data-tone", "none");
  });
});

/* Avisos de resultado e de renda (API 12b): `month_result` convertido + `consolidation`, ou `null` +
   `month_result_by_currency`. Contrato novo OPCIONAL: sem esses campos nada muda. */
describe("avisos com duas moedas", () => {
  const RESULT_ALERT = { id: "result_on_track", level: "on_track", type: "result_on_track", category: null, budget: null, trend: null, income: null, on_track_categories: [], on_track_baseline_months: [], largest_transactions: [] };
  const figures = (inc, exp, res, cur) => ({ income: money(inc, cur), expenses: money(exp, cur), result: money(res, cur) });
  /** Abre a lista completa da gaveta ("Ver todos os avisos") e devolve a linha que contém o texto. */
  const listRow = async (text) => {
    fireEvent.click(screen.getByRole("button", { name: /Ver todos os avisos|Ver detalhes/ }));
    const drawer = await screen.findByTestId("alerts-drawer");
    const matches = within(drawer).getAllByText((_, el) => el.children.length === 0 && el.textContent.includes(text) || (el.tagName === "SPAN" && el.textContent.includes(text)));
    return matches[0].closest("button, [role=button], li") ?? matches[0];
  };
  const openByText = async (text) => {
    fireEvent.click(await listRow(text));
    return screen.findByTestId("alert-detail");
  };

  it("resultado convertido: ResultBody leva o recibo da resposta", async () => {
    serve({
      alerts: [{ ...RESULT_ALERT, result: figures(9200, 4236, 4964, "BRL") }],
      monthResult: figures(9200, 4236, 4964, "BRL"),
      alertsExtra: { consolidation: CONSOLIDATION },
    });
    await renderDash();
    const detail = await openByText("Resultado do mês");
    expect(within(detail).getByTestId("alert-resultado")).toHaveTextContent("R$ 4.964");
    expect(within(detail).getByTestId("alert-receipt")).toHaveTextContent(RECIBO);
  });

  it("uma moeda só (contrato atual, sem consolidation): nada muda e não há recibo", async () => {
    serve({ alerts: [{ ...RESULT_ALERT, result: figures(6500, 4420, 2080, "BRL") }], monthResult: figures(6500, 4420, 2080, "BRL") });
    await renderDash();
    const detail = await openByText("Resultado do mês");
    expect(within(detail).getByTestId("alert-resultado")).toHaveTextContent("R$ 2.080");
    expect(within(detail).queryByTestId("alert-receipt")).toBeNull();
  });

  it("sem cotação: a linha e o detalhe mostram as moedas lado a lado, nunca só a base", async () => {
    serve({
      alerts: [{ ...RESULT_ALERT, result: null }],
      monthResult: null,
      alertsExtra: {
        consolidation: SEM_COTACAO,
        month_result_by_currency: [figures(4800, 3136, 1664, "BRL"), figures(800, 200, 600, "USD")],
      },
    });
    await renderDash();
    expect(norm(await listRow("Resultado do mês"))).toContain("Resultado do mês R$ 1.664 + US$ 600");
    fireEvent.click(await listRow("Resultado do mês"));
    const detail = await screen.findByTestId("alert-detail");
    expect(within(detail).getByTestId("alert-entrou")).toHaveTextContent("R$ 4.800 + US$ 800");
    expect(within(detail).getByTestId("alert-saiu")).toHaveTextContent("R$ 3.136 + US$ 200");
    expect(within(detail).getByTestId("alert-resultado")).toHaveTextContent("R$ 1.664 + US$ 600");
    expect(within(detail).queryByTestId("alert-receipt")).toBeNull();
    expect(detail).not.toHaveTextContent("R$ 0");
  });

  it("gasto acima da renda (só com total convertido): IncomeBody leva o recibo", async () => {
    serve({
      alerts: [{ id: "spending_above_income", level: "urgent", type: "spending_above_income", category: null, budget: null, income: { declared_monthly_income: money(4000, "BRL"), spent: money(4236, "BRL"), over_by: money(236, "BRL") } }],
      alertsExtra: { consolidation: CONSOLIDATION },
    });
    await renderDash();
    const detail = await openByText("Gastos passaram");
    expect(within(detail).getByTestId("alert-over")).toHaveTextContent("R$ 236");
    expect(within(detail).getByTestId("alert-receipt")).toHaveTextContent(RECIBO);
  });

  it("C, efeito no mês: o resultado de hoje convertido leva o recibo", async () => {
    serve({
      alerts: [{ id: "budget_exceeded:Lazer:BRL", level: "urgent", type: "budget_exceeded", category: { tag_id: "t1", name: "Lazer", color: null }, budget: { limit: money(300, "BRL"), spent: money(440, "BRL"), remaining: money(-140, "BRL"), over_by: money(140, "BRL"), usage_percent: 146, days_remaining: 10, per_day: null, average: null, transaction_count: 3, result_without_overage: money(5104, "BRL") } }],
      monthResult: figures(9200, 4236, 4964, "BRL"),
      alertsExtra: { consolidation: CONSOLIDATION },
    });
    await renderDash();
    const detail = await openByText("Lazer passou");
    expect(within(detail).getByTestId("alert-effect-today")).toHaveTextContent("+R$ 4.964,00");
    expect(within(detail).getByTestId("alert-receipt")).toHaveTextContent(RECIBO);
  });
});
