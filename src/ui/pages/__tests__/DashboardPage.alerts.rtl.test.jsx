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

const RITMO_BOM = "BomGastou R$ 2.000,00 a menos que o previsto até hoje";

describe("avisos dentro do card principal", () => {
  it("ficam na coluna da direita do card principal, abaixo da barra da renda; não há card separado", async () => {
    serve();
    await renderDash();
    const main = screen.getByTestId("dashboard-main-card");
    const block = within(main).getByTestId("alerts-card");
    const bar = within(main).getByTestId("overview-income-bar");
    expect(bar.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByTestId("alerts-card")).toHaveLength(1);
  });

  it("no celular ficam abaixo da barra e antes da ação do estado", async () => {
    serve({ summary: { ...defaultSummary(), total_income: 0, total_expenses: 512.4, balance: -512.4, total_transactions: 3 } });
    await renderDash({ stateCtrl: { mounted: true, isMobile: true } });
    const block = screen.getByTestId("alerts-card");
    const bar = screen.getByTestId("overview-income-bar");
    expect(bar.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const action = screen.queryByTestId("overview-mobile-action");
    if (action) expect(block.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("card de avisos", () => {
  it("ritmo primeiro, depois até 3 de Urgente/Atenção na ordem do servidor e UMA linha resumo do Em dia", async () => {
    serve();
    await renderDash();
    expect(lines()).toEqual([
      RITMO_BOM,
      "UrgenteDelivery passou R$ 140 do limite",
      "AtençãoLazer em 86% do orçamento",
      "AtençãoAlimentação subiu 38%",
      "Bom2 pontos em dia: resultado e 2 categorias",
    ]);
    expect(screen.getByTestId("alerts-more").textContent).toBe("");
    expect(screen.getByText("Ver todos os avisos")).toBeInTheDocument();
    expect(api.calls.alerts[0].today).toBe("2026-04-15");
  });

  it("o '+N' diz o nível do que ficou de fora", async () => {
    const extra = { ...LAZER, id: "budget_near_limit:x", category: { ...LAZER.category, tag_id: "x", name: "Viagem" } };
    serve({ alerts: [DELIVERY, LAZER, ALIMENTACAO, extra, RESULTADO] });
    await renderDash();
    expect(lines().slice(1, 4)).toEqual([
      "UrgenteDelivery passou R$ 140 do limite",
      "AtençãoLazer em 86% do orçamento",
      "AtençãoAlimentação subiu 38%",
    ]);
    expect(screen.getByTestId("alerts-more")).toHaveTextContent("+1 aviso de atenção");
    expect(lines()[4]).toBe("Bom1 ponto em dia: resultado");
  });

  it("a linha do ritmo segue o tom do ritmo: Atenção (âmbar) e Urgente (vermelho) com 'a mais'", async () => {
    serve({ summary: { ...defaultSummary(), total_income: 1000, total_expenses: 2500, balance: -1500, total_transactions: 3 } });
    await renderDash();
    expect(lines()[0]).toBe("AtençãoGastou R$ 100,00 a mais que o previsto até hoje");
    cleanup();
    serve({ summary: { ...defaultSummary(), total_income: 1000, total_expenses: 3000, balance: -2000, total_transactions: 3 } });
    await renderDash();
    expect(lines()[0]).toBe("UrgenteGastou R$ 600,00 a mais que o previsto até hoje");
  });

  it("sem renda a linha do ritmo não aparece", async () => {
    serve();
    await renderDash({ declaredMonthlyIncome: null });
    expect(lines()[0]).toBe("UrgenteDelivery passou R$ 140 do limite");
    expect(screen.queryByText(/que o previsto/)).toBeNull();
  });

  it("não mostra a etiqueta 'hoje' com o período em andamento", async () => {
    serve();
    await renderDash();
    expect(screen.queryByTestId("alerts-today-label")).toBeNull();
  });

  it("com um período encerrado escolhido os avisos ganham 'hoje, DD/MM', e a etiqueta some ao voltar ao período atual", async () => {
    localStorage.setItem(
      "fincla.dashboard.period.v1",
      JSON.stringify({ version: 1, orgs: { "org-alerts": { presetId: "mes_passado", customStart: "2026-03-01", customEnd: "2026-03-31" } } }),
    );
    serve();
    await renderDash();
    expect(screen.getByTestId("alerts-today-label")).toHaveTextContent("hoje, 15/04");
    expect(lines().some((l) => l.includes("Delivery passou R$ 140 do limite"))).toBe(true);
    const trigger = screen.getAllByRole("button", { expanded: false }).find((b) => /mês passado|mês ant|mar/i.test(b.textContent + b.getAttribute("aria-label")));
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByRole("menuitemradio", { name: /Este mês/ }));
    await waitFor(() => expect(screen.queryByTestId("alerts-today-label")).toBeNull());
  });

  it.each([
    ["seis_meses", "2026-04-01", "2026-04-15"],
    ["personalizado", "2026-05-02", "2026-05-20"],
    ["personalizado", "2026-03-20", "2026-04-10"],
  ])("a etiqueta 'hoje' também aparece quando o período não é o mês corrente em andamento (%s %s a %s)", async (presetId, customStart, customEnd) => {
    localStorage.setItem("fincla.dashboard.period.v1", JSON.stringify({ version: 1, orgs: { "org-alerts": { presetId, customStart, customEnd } } }));
    serve();
    await renderDash();
    expect(screen.getByTestId("alerts-today-label")).toHaveTextContent("hoje, 15/04");
  });

  it("com período encerrado a linha do ritmo não aparece; o resto do bloco e a etiqueta ficam", async () => {
    localStorage.setItem(
      "fincla.dashboard.period.v1",
      JSON.stringify({ version: 1, orgs: { "org-alerts": { presetId: "mes_passado", customStart: "2026-03-01", customEnd: "2026-03-31" } } }),
    );
    serve();
    await renderDash();
    expect(screen.queryByText(/previsto até hoje/)).toBeNull();
    expect(screen.getByTestId("alerts-today-label")).toHaveTextContent("hoje, 15/04");
    expect(lines()).toEqual([
      "UrgenteDelivery passou R$ 140 do limite",
      "AtençãoLazer em 86% do orçamento",
      "AtençãoAlimentação subiu 38%",
      "Bom2 pontos em dia: resultado e 2 categorias",
    ]);
  });

  it("sem avisos o positivo é o conteúdo; o card continua clicável com 'Ver detalhes' e a gaveta abre com 'Em dia'", async () => {
    serve({ alerts: [], highestBudgetUsage: 55 });
    await renderDash();
    expect(lines()).toEqual([RITMO_BOM, "BomTodos os orçamentos abaixo de 70%"]);
    expect(screen.getByTestId("alerts-card")).toHaveAttribute("role", "button");
    expect(screen.getByText("Ver detalhes")).toBeInTheDocument();
    openCard();
    const drawer = await screen.findByTestId("alerts-drawer");
    expect(within(drawer).getByRole("heading", { level: 3, name: "Em dia · 2" })).toBeInTheDocument();
    expect(within(drawer).getAllByTestId("alerts-row").map(norm)).toEqual(["BomGastou R$ 2.000,00 a menos que o previsto até hoje", "BomTodos os orçamentos abaixo de 70%"]);
  });

  it("sem orçamentos não afirma 'abaixo de 70%'", async () => {
    serve({ alerts: [], highestBudgetUsage: null });
    await renderDash();
    expect(screen.getByTestId("alerts-positive")).toHaveTextContent("Nada pede atenção hoje");
  });

  it("só 'Em dia': ritmo e positivo na lista (sem a linha resumo), e o card abre a lista", async () => {
    serve({ alerts: [RESULTADO, EM_DIA], highestBudgetUsage: 40 });
    await renderDash();
    expect(lines()).toEqual([RITMO_BOM, "BomTodos os orçamentos abaixo de 70%"]);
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
    expect(headings).toEqual(["Urgente · 1", "Atenção · 2", "Em dia · 3"]);
    const rows = within(drawer).getAllByTestId("alerts-row").map(norm);
    expect(rows).toEqual([
      "UrgenteDelivery passou R$ 140 do limite",
      "AtençãoLazer em 86% do orçamento",
      "AtençãoAlimentação subiu 38%",
      "BomGastou R$ 2.000,00 a menos que o previsto até hoje",
      "BomResultado do mês +R$ 2.080",
      "Bom2 categorias no nível de sempre",
    ]);
    // Só o ✕ do cabeçalho é botão: as linhas não têm botões.
    expect(within(drawer).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toContain("Fechar");
    for (const row of within(drawer).getAllByTestId("alerts-row")) expect(within(row).queryByRole("button")).toBeNull();
    // O 'Bom' do ritmo não tem detalhe: a linha não é um botão.
    expect(within(drawer).getAllByTestId("alerts-row")[3]).not.toHaveAttribute("role");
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
    expect(within(detail).getByTestId("alert-spent")).toHaveTextContent("R$ 516");
    expect(within(detail).getByTestId("alert-limit")).toHaveTextContent("R$ 600");
    expect(within(detail).getByTestId("alert-remaining")).toHaveTextContent("R$ 84");
    expect(within(detail).getByTestId("alert-days")).toHaveTextContent("faltam 11 dias · cerca de R$ 8 por dia");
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
    expect(within(detail).getByTestId("alert-over")).toHaveTextContent("R$ 140");
    expect(within(detail).queryByTestId("alert-remaining")).toBeNull();
    expect(within(detail).getByTestId("alert-days")).toHaveTextContent(/^faltam 11 dias$/);
  });

  it("orçamento com tendência mostra a linha 'Acima da sua média' com valores e meses", async () => {
    serve();
    await renderDash();
    openCard();
    fireEvent.click((await screen.findAllByTestId("alerts-row"))[0]);
    const detail = await screen.findByTestId("alert-detail");
    expect(within(detail).getByTestId("alert-trend")).toHaveTextContent(
      "Acima da sua média: R$ 640 contra média de R$ 320 (ago a out), +100%",
    );
  });

  it("orçamento sem tendência não mostra a linha de média", async () => {
    serve();
    await renderDash();
    openCard();
    fireEvent.click((await screen.findAllByTestId("alerts-row"))[1]);
    const detail = await screen.findByTestId("alert-detail");
    expect(within(detail).getByTestId("alert-days")).toBeInTheDocument();
    expect(within(detail).queryByTestId("alert-trend")).toBeNull();
  });

  it("'‹ Avisos' volta à lista", async () => {
    serve();
    await renderDash();
    openCard();
    fireEvent.click((await screen.findAllByTestId("alerts-row"))[1]);
    fireEvent.click(within(await screen.findByTestId("alert-detail")).getByRole("button", { name: "Avisos" }));
    expect(await screen.findAllByTestId("alerts-row")).toHaveLength(6);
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

  it("com um aviso só, 'Ver detalhes' e o card abrem a LISTA (com o Em dia); tocar na linha do aviso abre o detalhe", async () => {
    serve({ alerts: [LAZER, RESULTADO, EM_DIA] });
    await renderDash();
    fireEvent.click(screen.getByText("Ver detalhes"));
    expect((await screen.findAllByRole("heading", { level: 3 })).map(norm)).toEqual(["Atenção · 1", "Em dia · 3"]);
    expect(screen.queryByTestId("alert-detail")).toBeNull();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByTestId("alerts-drawer")).toBeNull());
    openCard();
    expect(await screen.findByText("Toque num aviso para ver o detalhe")).toBeInTheDocument();
  });

  it("tocar numa linha do card abre o detalhe dela na mesma gaveta; '‹ Avisos' leva à lista", async () => {
    serve();
    await renderDash();
    fireEvent.click(screen.getAllByTestId("alerts-line")[2]);
    const detail = await screen.findByTestId("alert-detail");
    expect(within(detail).getByTestId("alert-spent")).toHaveTextContent("R$ 516");
    expect(screen.getAllByTestId("alerts-drawer")).toHaveLength(1);
    fireEvent.click(within(detail).getByRole("button", { name: "Avisos" }));
    expect((await screen.findAllByRole("heading", { level: 3 })).map(norm)).toEqual(["Urgente · 1", "Atenção · 2", "Em dia · 3"]);
  });

  it("as linhas do card que não são um aviso (ritmo, resumo do Em dia) abrem a lista", async () => {
    serve();
    await renderDash();
    fireEvent.click(screen.getAllByTestId("alerts-line")[0]);
    expect(await screen.findByText("Toque num aviso para ver o detalhe")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByTestId("alerts-drawer")).toBeNull());
    fireEvent.click(screen.getAllByTestId("alerts-line")[4]);
    expect(await screen.findByText("Toque num aviso para ver o detalhe")).toBeInTheDocument();
    expect(screen.queryByTestId("alert-detail")).toBeNull();
  });

  it("as linhas do card respondem ao toque (P7) e não são botões", async () => {
    serve();
    await renderDash();
    for (const line of screen.getAllByTestId("alerts-line")) {
      expect(line.firstElementChild).toHaveClass("fincla-press");
      expect(within(line).queryByRole("button")).toBeNull();
    }
  });

  it("'Em dia' abre as categorias com o gasto e a média; tocar numa abre os lançamentos dela", async () => {
    serve();
    await renderDash();
    openCard();
    fireEvent.click((await screen.findAllByTestId("alerts-row"))[5]);
    const detail = await screen.findByTestId("alert-detail");
    expect(norm(detail)).toContain("Gasto de abril até hoje · média de ago a out");
    expect(within(detail).getAllByTestId("alert-ontrack-category").map(norm)).toEqual([
      "MoradiaR$ 1.800 · média R$ 1.800",
      "SaúdeR$ 210 · média R$ 230",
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
    expect(within(detail).getByTestId("alert-spent")).toHaveTextContent("R$ 414");
    expect(within(detail).getByTestId("alert-average")).toHaveTextContent("R$ 300");
    expect(norm(detail)).toContain("Média de ago a out");
    expect(within(detail).getAllByTestId("alert-largest-tx").map(norm)).toEqual(["Mercado grande · 8 novR$ 262,00"]);
  });

  it("no celular a gaveta é a folha que sobe de baixo", async () => {
    serve();
    await renderDash({ stateCtrl: { mounted: true, isMobile: true } });
    openCard();
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText("Avisos de abril")).toBeInTheDocument();
    expect(within(sheet).getAllByTestId("alerts-row")).toHaveLength(6);
  });
});

describe("avisos de renda", () => {
  it("gasto acima da renda e sem receita têm frase própria e detalhe sem ações", async () => {
    serve({ alerts: contract.income_alerts.alerts });
    await renderDash();
    expect(lines().slice(1).map((l) => l.replace(/^(Urgente|Atenção)/, ""))).toEqual([
      "Gastos passaram R$ 500 da sua renda",
      "Nenhuma receita neste mês até agora",
    ]);
    openCard();
    fireEvent.click((await screen.findAllByTestId("alerts-row"))[0]);
    const detail = await screen.findByTestId("alert-detail");
    expect(within(detail).getByTestId("alert-income")).toHaveTextContent("R$ 6.000");
    expect(within(detail).getByTestId("alert-spent")).toHaveTextContent("R$ 6.500");
    expect(within(detail).queryByTestId("alert-actions")).toBeNull();
  });
});
