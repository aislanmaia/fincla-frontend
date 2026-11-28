/** @vitest-environment jsdom */

import React from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { setupServer } from "msw/node";
import { DashboardPage } from "../DashboardPage.jsx";
import { FinclaPageContext } from "../../routing/finclaPageContext.jsx";
import { FAKE_TODAY, apiAccountBalance, balanceSummary, dashboardApi, defaultSummary } from "../../../test/fakeDashboardApi.js";
import contract from "../../../api/__fixtures__/overview_alerts.example.json";

/**
 * Card de avisos, gaveta e detalhe (#376), com a API dublada pela rede (MSW) e o hook de dados
 * REAL. Os avisos vêm do exemplo canônico do contrato (`overview_alerts.example.json`): a ordem
 * que o servidor manda é a que a tela mostra.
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
  onNav.mockClear();
});
afterEach(() => {
  server.resetHandlers();
  cleanup();
  vi.useRealTimers();
});

const ALL = contract.overview_alerts.alerts;
const [DELIVERY, LAZER, ALIMENTACAO, RESULTADO, EM_DIA] = ALL;
const LAZER_TAG = LAZER.category.tag_id;
const MORADIA_TAG = EM_DIA.on_track_categories[0].category.tag_id;

const onNav = vi.fn();
const baseProps = {
  onNav,
  stateCtrl: { mounted: true, isMobile: false },
  dataMode: "live",
  organizationId: "org-alerts",
  declaredMonthlyIncome: 4800,
  onNewTx: vi.fn(),
};

function serve(overrides = {}) {
  api = dashboardApi({
    summary: { ...defaultSummary(), total_income: 1000, total_expenses: 400, balance: 600, total_transactions: 3 },
    balanceSummary: balanceSummary(5000),
    orgBalances: {
      as_of: "2026-04-15T12:00:00",
      total: { amount: "5000", currency: "BRL" },
      accounts: [apiAccountBalance({ id: "a0", name: "Conta corrente", balance: 5000, currency: "BRL" })],
    },
    accounts: [{ id: "a0", name: "Conta corrente", type: "checking", institution: "Banco", include_in_total: true }],
    alerts: ALL,
    ...overrides,
  });
  server.resetHandlers(...api.handlers);
}

async function renderDash(props = {}) {
  render(
    <FinclaPageContext.Provider value={{ pages: {}, user: { first_name: "Rafael" } }}>
      <DashboardPage {...baseProps} {...props} />
    </FinclaPageContext.Provider>,
  );
  await screen.findByTestId("alerts-card");
}

const lines = () => screen.getAllByTestId("alerts-line").map((l) => l.textContent.replace(/\s+/g, " ").trim());
const norm = (el) => el.textContent.replace(/\s+/g, " ").trim();
const openCard = () => fireEvent.click(screen.getByTestId("alerts-card"));

describe("card de avisos", () => {
  it("lista até 3 avisos na ordem do servidor, com o nível, e o resto vira +N", async () => {
    serve();
    await renderDash();
    expect(lines()).toEqual([
      "UrgenteDelivery passou R$ 140,00 do limite",
      "AtençãoLazer em 86% do orçamento",
      "AtençãoAlimentação subiu 38%",
    ]);
    expect(screen.getByTestId("alerts-more")).toHaveTextContent("+2 avisos");
    expect(screen.getByText("Ver todos os avisos")).toBeInTheDocument();
    expect(api.calls.alerts[0].today).toBe("2026-04-15");
  });

  it("não mostra a etiqueta 'hoje' com o período em andamento", async () => {
    serve();
    await renderDash();
    expect(screen.queryByTestId("alerts-today-label")).toBeNull();
  });

  it("com um período encerrado escolhido, os avisos ganham a etiqueta 'hoje, DD/MM'", async () => {
    localStorage.setItem(
      "fincla.dashboard.period.v1",
      JSON.stringify({ version: 1, orgs: { "org-alerts": { presetId: "mes_passado", customStart: "2026-03-01", customEnd: "2026-03-31" } } }),
    );
    serve();
    await renderDash();
    expect(screen.getByTestId("alerts-today-label")).toHaveTextContent("hoje, 15/04");
    expect(lines()[0]).toContain("Delivery passou R$ 140,00 do limite");
  });

  it("sem avisos de atenção o positivo é o conteúdo, e o card não abre nada", async () => {
    serve({ alerts: [], highestBudgetUsage: 55 });
    await renderDash();
    expect(screen.getByTestId("alerts-positive")).toHaveTextContent("Todos os orçamentos abaixo de 70%");
    expect(screen.getByTestId("alerts-card")).not.toHaveAttribute("role", "button");
  });

  it("sem orçamentos não afirma 'abaixo de 70%'", async () => {
    serve({ alerts: [], highestBudgetUsage: null });
    await renderDash();
    expect(screen.getByTestId("alerts-positive")).toHaveTextContent("Nada pede atenção hoje");
  });

  it("só 'Em dia': o positivo vem primeiro, depois as linhas Em dia, e o card abre a lista", async () => {
    serve({ alerts: [RESULTADO, EM_DIA], highestBudgetUsage: 40 });
    await renderDash();
    expect(lines().map((l) => l.replace(/^Bom/, ""))).toEqual([
      "Todos os orçamentos abaixo de 70%",
      "Resultado do mês +R$ 2.080,00",
      "2 categorias no nível de sempre",
    ]);
    openCard();
    expect(await screen.findByText("Toque num aviso para ver o detalhe")).toBeInTheDocument();
  });
});

describe("gaveta A", () => {
  it("o card inteiro abre a lista por nível, na ordem do servidor e sem botões nas linhas", async () => {
    serve();
    await renderDash();
    openCard();
    const drawer = await screen.findByTestId("alerts-drawer");
    expect(within(drawer).getByRole("heading", { name: "Avisos de abril" })).toBeInTheDocument();
    const headings = within(drawer).getAllByRole("heading", { level: 3 }).map(norm);
    expect(headings).toEqual(["Urgente · 1", "Atenção · 2", "Em dia · 2"]);
    const rows = within(drawer).getAllByTestId("alerts-row").map(norm);
    expect(rows).toEqual([
      "UrgenteDelivery passou R$ 140,00 do limite",
      "AtençãoLazer em 86% do orçamento",
      "AtençãoAlimentação subiu 38%",
      "BomResultado do mês +R$ 2.080,00",
      "Bom2 categorias no nível de sempre",
    ]);
    // Só o ✕ do cabeçalho é botão: as linhas não têm botões.
    expect(within(drawer).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toContain("Fechar");
    for (const row of within(drawer).getAllByTestId("alerts-row")) expect(within(row).queryByRole("button")).toBeNull();
  });

  it("Esc fecha a gaveta e o foco volta ao card", async () => {
    serve();
    await renderDash();
    const card = screen.getByTestId("alerts-card");
    card.focus();
    openCard();
    await screen.findByTestId("alerts-drawer");
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByTestId("alerts-drawer")).toBeNull());
    expect(document.activeElement).toBe(card);
  });

  it("tocar num aviso de orçamento abre o detalhe na mesma gaveta, com os números e os maiores lançamentos", async () => {
    serve();
    await renderDash();
    openCard();
    fireEvent.click(await screen.findByText("Lazer em", { exact: false, selector: "[data-testid=alerts-row] *" }));
    const detail = await screen.findByTestId("alert-detail");
    expect(within(detail).getByTestId("alert-spent")).toHaveTextContent("R$ 516,00");
    expect(within(detail).getByTestId("alert-limit")).toHaveTextContent("R$ 600,00");
    expect(within(detail).getByTestId("alert-remaining")).toHaveTextContent("R$ 84,00");
    expect(within(detail).getByTestId("alert-days")).toHaveTextContent("faltam 11 dias · cerca de R$ 7,64 por dia");
    expect(within(detail).getAllByTestId("alert-largest-tx").map(norm)).toEqual([
      "Show · 14 novR$ 180,00",
      "Bar · 9 novR$ 126,00",
      "Cinema · 3 novR$ 64,00",
    ]);
    expect(within(detail).getAllByRole("button").map(norm)).toEqual(["Avisos", "Ver lançamentos de Lazer"]);
    // A mesma gaveta: continua um só diálogo.
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
  });

  it("orçamento estourado mostra quanto passou em vez de 'Ainda cabe'", async () => {
    serve();
    await renderDash();
    openCard();
    fireEvent.click((await screen.findAllByTestId("alerts-row"))[0]);
    const detail = await screen.findByTestId("alert-detail");
    expect(within(detail).getByTestId("alert-over")).toHaveTextContent("R$ 140,00");
    expect(within(detail).queryByTestId("alert-remaining")).toBeNull();
    expect(within(detail).getByTestId("alert-days")).toHaveTextContent(/^faltam 11 dias$/);
  });

  it("'‹ Avisos' volta à lista", async () => {
    serve();
    await renderDash();
    openCard();
    fireEvent.click((await screen.findAllByTestId("alerts-row"))[1]);
    fireEvent.click(within(await screen.findByTestId("alert-detail")).getByRole("button", { name: "Avisos" }));
    expect(await screen.findAllByTestId("alerts-row")).toHaveLength(5);
    expect(screen.queryByTestId("alert-detail")).toBeNull();
  });

  it("'Ver lançamentos' abre Transações com a categoria e o período do aviso", async () => {
    serve();
    await renderDash();
    openCard();
    fireEvent.click((await screen.findAllByTestId("alerts-row"))[1]);
    fireEvent.click(await screen.findByRole("button", { name: "Ver lançamentos de Lazer" }));
    expect(onNav).toHaveBeenCalledTimes(1);
    expect(onNav).toHaveBeenCalledWith("transactions", { filterCat: LAZER_TAG, txFrom: "2026-04-01", txTo: "2026-04-30" });
    await waitFor(() => expect(screen.queryByTestId("alerts-drawer")).toBeNull());
  });

  it("com um aviso só (Urgente/Atenção), o card abre direto no detalhe e '‹ Avisos' leva à lista com o Em dia", async () => {
    serve({ alerts: [LAZER, RESULTADO, EM_DIA] });
    await renderDash();
    openCard();
    const detail = await screen.findByTestId("alert-detail");
    expect(within(detail).getByTestId("alert-spent")).toHaveTextContent("R$ 516,00");
    fireEvent.click(within(detail).getByRole("button", { name: "Avisos" }));
    const headings = (await screen.findAllByRole("heading", { level: 3 })).map(norm);
    expect(headings).toEqual(["Atenção · 1", "Em dia · 2"]);
  });

  it("'Em dia' abre as categorias com o gasto e a média; tocar numa abre os lançamentos dela", async () => {
    serve();
    await renderDash();
    openCard();
    fireEvent.click((await screen.findAllByTestId("alerts-row"))[4]);
    const detail = await screen.findByTestId("alert-detail");
    expect(norm(detail)).toContain("Gasto de abril até hoje · média de ago a out");
    expect(within(detail).getAllByTestId("alert-ontrack-category").map(norm)).toEqual([
      "MoradiaR$ 1.800,00 · média R$ 1.800,00",
      "SaúdeR$ 210,00 · média R$ 230,00",
    ]);
    expect(within(detail).queryByTestId("alert-actions")).toBeNull();
    fireEvent.click(within(detail).getAllByTestId("alert-ontrack-category")[0]);
    expect(onNav).toHaveBeenCalledWith("transactions", { filterCat: MORADIA_TAG, txFrom: "2026-04-01", txTo: "2026-04-30" });
  });

  it("categoria acima da média mostra gasto, média e o maior lançamento", async () => {
    serve();
    await renderDash();
    openCard();
    fireEvent.click((await screen.findAllByTestId("alerts-row"))[2]);
    const detail = await screen.findByTestId("alert-detail");
    expect(within(detail).getByTestId("alert-spent")).toHaveTextContent("R$ 414,00");
    expect(within(detail).getByTestId("alert-average")).toHaveTextContent("R$ 300,00");
    expect(norm(detail)).toContain("Média de ago a out");
    expect(within(detail).getAllByTestId("alert-largest-tx").map(norm)).toEqual(["Mercado grande · 8 novR$ 262,00"]);
  });

  it("no celular a gaveta é a folha que sobe de baixo", async () => {
    serve();
    await renderDash({ stateCtrl: { mounted: true, isMobile: true } });
    openCard();
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText("Avisos de abril")).toBeInTheDocument();
    expect(within(sheet).getAllByTestId("alerts-row")).toHaveLength(5);
  });
});

describe("avisos de renda", () => {
  it("gasto acima da renda e sem receita têm frase própria e detalhe sem ações", async () => {
    serve({ alerts: contract.income_alerts.alerts });
    await renderDash();
    expect(lines().map((l) => l.replace(/^(Urgente|Atenção)/, ""))).toEqual([
      "Gastos passaram R$ 500,00 da sua renda",
      "Nenhuma receita neste mês até agora",
    ]);
    openCard();
    fireEvent.click((await screen.findAllByTestId("alerts-row"))[0]);
    const detail = await screen.findByTestId("alert-detail");
    expect(within(detail).getByTestId("alert-income")).toHaveTextContent("R$ 6.000,00");
    expect(within(detail).getByTestId("alert-spent")).toHaveTextContent("R$ 6.500,00");
    expect(within(detail).queryByTestId("alert-actions")).toBeNull();
  });
});
