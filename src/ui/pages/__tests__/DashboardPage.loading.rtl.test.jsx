/** @vitest-environment jsdom */

import React, { Profiler } from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it, expect, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { setupServer } from "msw/node";
import { DashboardPage } from "../DashboardPage.jsx";
import { FinclaPageContext } from "../../routing/finclaPageContext.jsx";
import { useDashboardData } from "../../features/dashboard/useDashboardData.js";
import { clearDashboardCache } from "../../features/dashboard/dashboardCache.js";
import { widthBucket, writeHeight } from "../../features/dashboard/dashboardShape.js";
import {
  FAKE_TODAY,
  apiAccountBalance,
  apiCategory,
  apiSeries,
  apiTransaction,
  balanceSummary,
  dashboardApi,
  defaultSummary,
} from "../../../test/fakeDashboardApi.js";

/**
 * Carregamento da Visão Geral: dado que ainda não chegou NUNCA aparece como "sem dados".
 * A API é dublada pela rede (MSW) com respostas ADIADAS (promessas que o teste resolve), e um
 * `Profiler` registra a tela a CADA commit — o `act` do RTL esconderia o primeiro quadro, o log não.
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
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(FAKE_TODAY);
  localStorage.clear();
  clearDashboardCache();
});
afterEach(() => {
  server.resetHandlers();
  cleanup();
  vi.useRealTimers();
});

function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

const EMPTY_TEXT = /Nenhuma despesa categorizada|Nenhuma transação neste mês|Nenhuma despesa recorrente|Ainda sem lançamentos|Desbloqueado com a primeira/;

/** O que NÃO pode aparecer enquanto o dado não chegou. */
function violations() {
  const found = [];
  if (screen.queryByText(EMPTY_TEXT)) found.push(`vazio: ${screen.queryByText(EMPTY_TEXT).textContent}`);
  if (screen.queryByTestId("dashboard-empty-state")) found.push("onboarding");
  const dashes = screen.queryAllByText("—");
  if (dashes.length) found.push(`travessão x${dashes.length}`);
  return found;
}

const serve = (overrides = {}) => {
  const api = dashboardApi({
    summary: { ...defaultSummary(), total_income: 1000, total_expenses: 400, balance: 600, total_transactions: 3 },
    balanceSummary: balanceSummary(5000),
    orgBalances: {
      as_of: "2026-04-15T12:00:00",
      total: { amount: "5000", currency: "BRL" },
      accounts: [apiAccountBalance({ id: "a1", name: "Conta corrente", balance: 5000 })],
    },
    accounts: [{ id: "a1", name: "Conta corrente", type: "checking", institution: "Banco", include_in_total: true }],
    transactions: [
      apiTransaction({ id: "t1", description: "Mercado", value: 190.4, category: "Alimentação" }),
      apiTransaction({ id: "t2", description: "Ônibus", value: 38.5, category: "Transporte" }),
    ],
    categories: [
      apiCategory({ id: "c-alim", name: "Alimentação", total: 190.4 }),
      apiCategory({ id: "c-trans", name: "Transporte", total: 38.5 }),
    ],
    recurringSeries: [apiSeries({ id: "s1", description: "Aluguel", value: 1200, next_occurrence: "2026-04-20" })],
    ...overrides,
  });
  server.resetHandlers(...api.handlers);
  return api;
};

const baseProps = {
  onNav: vi.fn(),
  stateCtrl: { mounted: true, isMobile: false },
  dataMode: "live",
  organizationId: "org-load",
  declaredMonthlyIncome: 4800,
  onNewTx: vi.fn(),
};

/** Renderiza e devolve o log de violações de CADA commit. */
function renderLogged(props = {}) {
  const log = [];
  const onRender = () => log.push(violations());
  const view = render(
    <FinclaPageContext.Provider value={{ pages: {}, user: { first_name: "Rafael" } }}>
      <Profiler id="dash" onRender={onRender}>
        <DashboardPage {...baseProps} {...props} />
      </Profiler>
    </FinclaPageContext.Provider>,
  );
  return { view, log };
}

const settle = (ms = 60) => act(() => new Promise((r) => setTimeout(r, ms)));
const flat = (log) => log.flat();

describe("carregando: nunca 'sem dados'", () => {
  it("com toda a API adiada, nenhum commit mostra vazio, onboarding ou travessão", async () => {
    const gate = deferred();
    serve({ gate: gate.promise });
    const { log } = renderLogged();
    await settle(400); // passa do atraso e do esqueleto visível
    expect(log.length).toBeGreaterThan(0);
    expect(flat(log)).toEqual([]);

    gate.resolve();
    await screen.findAllByTestId("recent-tx-row", {}, { timeout: 5000 });
    await screen.findAllByTestId("where-row");
    expect(screen.getByTestId("overview-saiu")).toHaveTextContent("400");
    expect(flat(log)).toEqual([]);
  });

  it("organização ainda sem resposta da sessão não é 'sem organização'", () => {
    serve();
    const { view } = renderLogged({ organizationId: null, sessionSettled: false });
    expect(screen.queryByTestId("dashboard-empty-state")).toBeNull();
    view.unmount();
    renderLogged({ organizationId: null, sessionSettled: true });
    expect(screen.getByTestId("dashboard-empty-state")).toBeTruthy();
  });

  it("a moeda base ainda não chegou: valores são esqueleto, não travessão", async () => {
    const org = deferred();
    serve({ gates: { org: org.promise } });
    const { log } = renderLogged();
    await settle(400);
    expect(flat(log)).toEqual([]);
    expect(screen.queryByTestId("overview-saiu")).toBeNull();
    org.resolve();
    await waitFor(() => expect(screen.getByTestId("overview-saiu")).toHaveTextContent("400"));
    expect(flat(log)).toEqual([]);
  });

  it("falha nas transações vira erro NA seção, não 'Nenhuma transação'", async () => {
    serve({ transactions: null });
    const { log } = renderLogged();
    const recent = await screen.findByTestId("recent-transactions");
    await waitFor(() => expect(within(recent).getByTestId("section-error")).toBeTruthy(), { timeout: 8000 });
    expect(screen.queryByText(/Nenhuma transação neste mês/)).toBeNull();
    expect(flat(log).filter((v) => v.startsWith("vazio"))).toEqual([]);
    expect(within(recent).getByRole("button", { name: "Tentar de novo" })).toBeTruthy();
  }, 20000);

  it("falha nas recorrências vira erro NA seção, não 'Nenhuma despesa recorrente'", async () => {
    serve();
    const { http, HttpResponse } = await import("msw");
    server.use(http.get("*/v1/recurring-series", () => HttpResponse.json({ detail: "x" }, { status: 503 })));
    renderLogged();
    const upcoming = await screen.findByTestId("upcoming-debits", {}, { timeout: 8000 });
    await waitFor(() => expect(within(upcoming).getByTestId("section-error")).toBeTruthy(), { timeout: 8000 });
    expect(screen.queryByText(/Nenhuma despesa recorrente/)).toBeNull();
  }, 20000);
});

describe("hook de dados", () => {
  it("já nasce carregando (antes de qualquer efeito)", () => {
    serve({ gate: deferred().promise });
    const seen = [];
    renderHook(() => {
      const d = useDashboardData({ organizationId: "org-load", dateStart: "2026-04-01", dateEnd: "2026-04-30" });
      seen.push(d);
      return d;
    });
    expect(seen[0].isLoading).toBe(true);
    expect(seen[0].hasLoaded).toBe(false);
    expect(Object.values(seen[0].parts)).toEqual(["loading", "loading", "loading", "loading", "loading"]);
  });
});

describe("seções independentes", () => {
  it("o card principal mostra os números antes de as transações chegarem", async () => {
    const tx = deferred();
    serve({ gates: { transactions: tx.promise } });
    renderLogged();
    await waitFor(() => expect(screen.getByTestId("overview-saiu")).toHaveTextContent("400"), { timeout: 5000 });
    expect(screen.queryByTestId("recent-tx-row")).toBeNull();
    expect(screen.getByTestId("recent-transactions-skeleton")).toHaveAttribute("aria-busy", "true");
    tx.resolve();
    await screen.findAllByTestId("recent-tx-row");
    expect(screen.queryByTestId("recent-transactions-skeleton")).toBeNull();
  });
});

describe("troca de período", () => {
  it("mantém o anterior, esmaecido, com título e barra do período antigo até chegar o novo", async () => {
    serve({
      summaryByStart: {
        "2026-03-01": { ...defaultSummary(), total_income: 900, total_expenses: 2400, balance: -1500, total_transactions: 5 },
      },
    });
    renderLogged();
    await waitFor(() => expect(screen.getByTestId("overview-saiu")).toHaveTextContent("400"), { timeout: 5000 });
    await screen.findAllByTestId("where-row");
    const fillBefore = screen.getByTestId("overview-income-fill").style.width;
    const headingBefore = screen.getByTestId("dashboard-headline-resultado").previousSibling.textContent;
    expect(parseFloat(fillBefore)).toBeGreaterThan(5);
    expect(headingBefore).toMatch(/Abril até hoje/);

    // Agora o período novo demora.
    const sum = deferred();
    serve({
      gates: { summary: sum.promise },
      summaryByStart: {
        "2026-03-01": { ...defaultSummary(), total_income: 900, total_expenses: 2400, balance: -1500, total_transactions: 5 },
      },
    });
    fireEvent.click(document.querySelector('button[aria-haspopup="dialog"]'));
    fireEvent.click(await screen.findByRole("menuitemradio", { name: /Mês passado/ }));

    await waitFor(() => expect(screen.getByTestId("period-dim")).toHaveAttribute("aria-busy", "true"));
    expect(screen.getByTestId("period-dim").style.opacity).toBe("0.55");
    expect(screen.getByTestId("overview-saiu")).toHaveTextContent("400");
    expect(screen.getByTestId("overview-income-fill").style.width).toBe(fillBefore);
    expect(screen.getByTestId("dashboard-headline-resultado").previousSibling.textContent).toBe(headingBefore);
    expect(screen.getAllByTestId("where-row").length).toBe(2);

    sum.resolve();
    await waitFor(() => expect(screen.getByTestId("overview-saiu")).toHaveTextContent("2.400"), { timeout: 5000 });
    expect(screen.getByTestId("period-dim")).not.toHaveAttribute("aria-busy");
    expect(screen.getByTestId("dashboard-headline-resultado").previousSibling.textContent).toMatch(/Março de 2026/);
  });
});

describe("voltar à tela", () => {
  it("monta de novo e os números da última visita aparecem no primeiro render, sem esqueleto", async () => {
    serve();
    const { http, HttpResponse } = await import("msw");
    server.use(http.get("*/v1/budgets", () => HttpResponse.json({ budgets: [], summary: {} })));
    const first = renderLogged();
    await waitFor(() => expect(screen.getByTestId("overview-saiu")).toHaveTextContent("400"), { timeout: 5000 });
    await screen.findAllByTestId("recent-tx-row");
    await settle(100);
    first.view.unmount();

    serve({ gate: deferred().promise }); // a atualização nunca chega
    server.use(http.get("*/v1/budgets", () => new Promise(() => {})));
    const again = renderLogged();
    // Saldo (contas), "Para onde foi" (limites) e as demais seções: nenhum esqueleto ao voltar.
    expect(screen.getByTestId("overview-account-row")).toBeTruthy();
    expect(screen.getByTestId("where-it-went")).toBeTruthy();
    expect(document.querySelector("[aria-busy='true']")).toBeNull();
    expect(screen.getByTestId("overview-saiu")).toHaveTextContent("400");
    expect(screen.getAllByTestId("recent-tx-row").length).toBe(2);
    expect(screen.queryByTestId("recent-transactions-skeleton")).toBeNull();
    // Voltar não esmaece: a atualização é silenciosa.
    expect(screen.getByTestId("period-dim").style.opacity).not.toBe("0.55");
    expect(flat(again.log)).toEqual([]);
  });

  it("o cache de uma organização não aparece em outra", async () => {
    serve();
    const first = renderLogged();
    await waitFor(() => expect(screen.getByTestId("overview-saiu")).toHaveTextContent("400"), { timeout: 5000 });
    await settle(100);
    first.view.unmount();
    serve({ gate: deferred().promise });
    renderLogged({ organizationId: "org-outra" });
    expect(screen.queryByTestId("overview-saiu")).toBeNull();
  });
});

describe("Tentar de novo: só a parte que falhou", () => {
  it("refaz só as transações; o resumo, o saldo e as demais seções não voltam ao esqueleto", async () => {
    const { http, HttpResponse } = await import("msw");
    const api = serve();
    let txCalls = 0;
    server.use(
      http.get("*/v1/transactions", () => {
        txCalls += 1;
        // as três tentativas automáticas falham; depois da quarta chamada (o clique) responde
        if (txCalls <= 3) return HttpResponse.json({ detail: "x" }, { status: 503 });
        return HttpResponse.json({
          data: [apiTransaction({ id: "t9", description: "Padaria", value: 12, category: "Alimentação" })],
          pagination: { page: 1, limit: 100, total: 1, has_next: false },
        });
      }),
    );
    renderLogged();
    const recent = await screen.findByTestId("recent-transactions", {}, { timeout: 15000 });
    const retry = await within(recent).findByRole("button", { name: "Tentar de novo" }, { timeout: 15000 });
    const summaryBefore = api.calls.summary;
    fireEvent.click(retry);
    await waitFor(() => expect(screen.getByText("Padaria")).toBeTruthy(), { timeout: 8000 });
    expect(api.calls.summary).toBe(summaryBefore); // o resumo NÃO foi relido
    expect(screen.getByTestId("overview-saiu")).toHaveTextContent("400");
    expect(screen.queryByTestId("alerts-skeleton")).toBeNull();
    expect(screen.queryByTestId("where-it-went-skeleton")).toBeNull();
  }, 40000);
});

describe("reserva das metas atrasada", () => {
  it("o Saldo total fica em esqueleto até a reserva chegar: a divisão não entra depois e empurra o card", async () => {
    const reserved = deferred();
    serve({
      gates: { reserved: reserved.promise },
      balanceSummary: balanceSummary(5000, { consolidation: { target_currency: "BRL", rates: [], unavailable: null } }),
      reserved: {
        totals: [{ currency: "BRL", amount: 400 }],
        by_account: [{ account_id: "a1", currency: "BRL", amount: 400 }],
        by_goal: [{ goal_id: "g1", name: "Viagem", currency: "BRL", amount: 400 }],
      },
    });
    renderLogged();
    await waitFor(() => expect(screen.getByTestId("overview-saiu")).toHaveTextContent("400"), { timeout: 5000 });
    await settle(500);
    const saldo = screen.getByTestId("dashboard-headline-saldo-conta");
    expect(saldo).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByTestId("overview-balance-BRL")).toBeNull();
    expect(screen.queryByTestId("goal-reserve-breakdown")).toBeNull();
    reserved.resolve();
    await screen.findByTestId("goal-reserve-breakdown");
    expect(screen.getByTestId("dashboard-headline-saldo-conta")).not.toHaveAttribute("aria-busy");
    expect(screen.getByTestId("overview-balance-BRL")).toBeTruthy();
  });
});

describe("espaço da reserva das metas no esqueleto", () => {
  it("com a altura da divisão guardada, o esqueleto reserva o mesmo espaço; ao chegar, o espaço dá lugar à divisão", async () => {
    writeHeight("org-load", `reserve:${widthBucket()}`, 90);
    const reserved = deferred();
    serve({
      gates: { reserved: reserved.promise },
      balanceSummary: balanceSummary(5000, { consolidation: { target_currency: "BRL", rates: [], unavailable: null } }),
      reserved: {
        totals: [{ currency: "BRL", amount: 400 }],
        by_account: [{ account_id: "a1", currency: "BRL", amount: 400 }],
        by_goal: [{ goal_id: "g1", name: "Viagem", currency: "BRL", amount: 400 }],
      },
    });
    renderLogged();
    await waitFor(() => expect(screen.getByTestId("overview-saiu")).toHaveTextContent("400"), { timeout: 5000 });
    const hole = screen.getByTestId("goal-reserve-placeholder");
    expect(hole.style.height).toBe("90px");
    reserved.resolve();
    await screen.findByTestId("goal-reserve-breakdown");
    expect(screen.queryByTestId("goal-reserve-placeholder")).toBeNull();
  });

  it("sem altura guardada (nunca houve divisão), não reserva espaço nenhum", async () => {
    serve({ gate: undefined });
    renderLogged();
    await waitFor(() => expect(screen.getByTestId("overview-saiu")).toHaveTextContent("400"), { timeout: 5000 });
    expect(screen.queryByTestId("goal-reserve-placeholder")).toBeNull();
  });
});

describe("altura mínima do esqueleto do card principal", () => {
  it("a sobra da altura mínima fica embaixo: as linhas da grade não esticam (senão a coluna da direita desce ao chegar o dado)", async () => {
    serve({ gate: deferred().promise });
    renderLogged();
    const card = await screen.findByTestId("dashboard-main-card", {}, { timeout: 5000 });
    expect(card.style.alignContent).toBe("start");
  });
});
