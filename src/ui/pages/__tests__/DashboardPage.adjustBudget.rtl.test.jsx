/** @vitest-environment jsdom */

import React from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { DashboardPage } from "../DashboardPage.jsx";
import { FinclaPageContext } from "../../routing/finclaPageContext.jsx";
import { FAKE_TODAY, apiAccountBalance, balanceSummary, dashboardApi, defaultSummary } from "../../../test/fakeDashboardApi.js";
import contract from "../../../api/__fixtures__/overview_alerts.example.json";

/**
 * "Ajustar orçamento" a partir do aviso (#377), com a API dublada pela rede (MSW) e o hook de
 * dados REAL. O servidor de mentira guarda o limite e o devolve nos avisos, para provar que o
 * card e a gaveta mostram o limite novo sem recarregar a página.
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
});
afterEach(() => {
  server.resetHandlers();
  cleanup();
  vi.useRealTimers();
});

const LAZER = contract.overview_alerts.alerts[1];
const LAZER_TAG = LAZER.category.tag_id;
const SPENT = 516;
const ADJUST = "Ajustar orçamento de Lazer";

const money = (amount) => ({ amount: Number(amount).toFixed(2), currency: "BRL" });

/** O aviso do Lazer com o limite que o servidor de mentira guarda agora. */
function lazerAlert(limit) {
  const usage = Math.round((SPENT / limit) * 100);
  return {
    ...LAZER,
    budget: { ...LAZER.budget, limit: money(limit), remaining: money(limit - SPENT), usage_percent: usage },
  };
}

function budgetRow(state) {
  return {
    id: "b-lazer",
    organization_id: "org-adjust",
    tag_id: LAZER_TAG,
    tag_name: "Lazer",
    tag_color: null,
    amount: money(state.limit),
    base_amount: money(state.base),
    month_limit: state.monthLimit ? { month: "2026-04", amount: money(state.monthLimit) } : null,
    period_type: "monthly",
    is_active: true,
    spent_amount: money(SPENT),
    remaining_amount: money(state.limit - SPENT),
    usage_percent: 0,
    status: "ok",
    created_at: "2026-01-01T00:00:00",
    updated_at: "2026-01-01T00:00:00",
    start_date: null,
    end_date: null,
  };
}

/** Limite do Lazer R$ 600; `put`/`patch` registram o que chegou, na ordem. */
function serve({ budgets = "ok", putStatus = 200, patchStatus = 200 } = {}) {
  const state = { limit: 600, base: 600, monthLimit: null };
  const log = [];
  const api = dashboardApi({
    summary: { ...defaultSummary(), total_income: 1000, total_expenses: 400, balance: 600, total_transactions: 3 },
    balanceSummary: balanceSummary(5000),
    orgBalances: {
      as_of: "2026-04-15T12:00:00",
      total: { amount: "5000", currency: "BRL" },
      accounts: [apiAccountBalance({ id: "a0", name: "Conta corrente", balance: 5000, currency: "BRL" })],
    },
    accounts: [{ id: "a0", name: "Conta corrente", type: "checking", institution: "Banco", include_in_total: true }],
    alerts: [LAZER],
  });
  server.resetHandlers(
    http.get("*/v1/overview/alerts", ({ request }) => {
      log.push({ call: "GET alerts", today: new URL(request.url).searchParams.get("today") });
      const alert = lazerAlert(state.limit);
      return HttpResponse.json({
        organization_id: "org",
        as_of_date: "2026-04-15",
        period_start: "2026-04-01",
        period_end: "2026-04-30",
        days_remaining: 16,
        alerts: [alert],
        counts: { urgent: 0, attention: 1, on_track: 0 },
        highest_budget_usage_percent: alert.budget.usage_percent,
      });
    }),
    http.get("*/v1/budgets", () => {
      if (budgets === "down") return HttpResponse.json({ detail: "fora do ar" }, { status: 503 });
      const rows = budgets === "none" ? [] : [budgetRow(state)];
      return HttpResponse.json({ budgets: rows, summary: { total_budgeted: 0, total_spent: 0, total_remaining: 0, budgets_exceeded: 0, budgets_warning: 0, budgets_ok: 0 } });
    }),
    http.put("*/v1/budgets/:id/month-limits/:month", async ({ request, params }) => {
      const body = await request.json();
      const org = new URL(request.url).searchParams.get("organization_id");
      log.push({ call: "PUT month-limit", id: params.id, month: params.month, org, body });
      if (putStatus !== 200) return HttpResponse.json({ detail: "falhou" }, { status: putStatus });
      state.monthLimit = Number(body.amount);
      state.limit = Number(body.amount);
      return HttpResponse.json(budgetRow(state));
    }),
    http.patch("*/v1/budgets/:id", async ({ request, params }) => {
      const body = await request.json();
      const org = new URL(request.url).searchParams.get("organization_id");
      log.push({ call: "PATCH budget", id: params.id, org, body });
      if (patchStatus !== 200) return HttpResponse.json({ detail: "falhou" }, { status: patchStatus });
      state.base = Number(body.amount);
      state.limit = Number(body.amount);
      state.monthLimit = null;
      return HttpResponse.json(budgetRow(state));
    }),
    ...api.handlers,
  );
  return { state, log };
}

async function renderDash(extra = {}) {
  render(
    <FinclaPageContext.Provider value={{ pages: {}, user: { first_name: "Rafael" } }}>
      <DashboardPage onNav={vi.fn()} stateCtrl={{ mounted: true, isMobile: false }} dataMode="live" organizationId="org-adjust" declaredMonthlyIncome={4800} onNewTx={vi.fn()} {...extra} />
    </FinclaPageContext.Provider>,
  );
  await screen.findByTestId("alerts-card");
}

const norm = (el) => el.textContent.replace(/\s+/g, " ").trim();
const cardLines = () => screen.getAllByTestId("alerts-line").map(norm);

async function openAdjust() {
  fireEvent.click(screen.getByTestId("alerts-card"));
  const drawerOrSheet = await screen.findByTestId("alert-detail");
  fireEvent.click(await within(drawerOrSheet).findByRole("button", { name: "Ajustar orçamento" }));
  return screen.findByRole("dialog", { name: ADJUST });
}

const writeLimit = (dialog, value) => fireEvent.change(within(dialog).getByLabelText("Novo limite mensal"), { target: { value } });

describe("Ajustar orçamento a partir do aviso", () => {
  it("a janela mostra o limite de hoje, o gasto do mês e a pílula da média, e o campo vem com o limite atual", async () => {
    serve();
    await renderDash();
    const dialog = await openAdjust();
    expect(norm(dialog)).toContain("Hoje: R$ 600 por mês · gasto em abril: R$ 516");
    expect(within(dialog).getByRole("button", { name: "Sua média: R$ 577" })).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Novo limite mensal")).toHaveValue("600,00");
    expect(within(dialog).getByRole("button", { name: "Salvar" })).toBeEnabled();
    expect(within(dialog).getAllByRole("radio").map((r) => r.closest("label").textContent)).toEqual(["Só abril", "Abril em diante"]);
    expect(within(dialog).getByRole("radio", { name: "Só abril" })).toBeChecked();
  });

  it("'Só abril': PUT no mês do período com o valor digitado, sem PATCH; o card e o detalhe mostram o limite novo sem recarregar", async () => {
    const { log } = serve();
    await renderDash();
    expect(cardLines()).toContain("AtençãoLazer em 86% do orçamento");
    const dialog = await openAdjust();
    writeLimit(dialog, "700");
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: ADJUST })).toBeNull());
    await waitFor(() => expect(cardLines()).toContain("AtençãoLazer em 74% do orçamento"));
    expect(screen.getByTestId("alert-limit")).toHaveTextContent("R$ 700");
    const writes = log.filter((l) => l.call !== "GET alerts" && l.call !== undefined);
    expect(writes).toEqual([{ call: "PUT month-limit", id: "b-lazer", month: "2026-04", org: "org-adjust", body: { amount: 700 } }]);
    // A leitura dos avisos veio DEPOIS da gravação.
    const putAt = log.findIndex((l) => l.call === "PUT month-limit");
    expect(log.slice(putAt + 1).some((l) => l.call === "GET alerts" && l.today === "2026-04-15")).toBe(true);
  });

  it("'Abril em diante': PATCH {amount} no orçamento, sem PUT de mês; o aviso mostra o limite novo", async () => {
    const { log, state } = serve();
    await renderDash();
    const dialog = await openAdjust();
    writeLimit(dialog, "750,50");
    fireEvent.click(within(dialog).getByRole("radio", { name: "Abril em diante" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: ADJUST })).toBeNull());
    await waitFor(() => expect(screen.getByTestId("alert-limit")).toHaveTextContent("R$ 751"));
    expect(log.filter((l) => l.call === "PUT month-limit")).toEqual([]);
    expect(log.filter((l) => l.call === "PATCH budget")).toEqual([{ call: "PATCH budget", id: "b-lazer", org: "org-adjust", body: { amount: 750.5 } }]);
    expect(state.base).toBe(750.5);
  });

  it("tocar em 'Sua média' preenche o campo e o PUT sai com a média", async () => {
    const { log } = serve();
    await renderDash();
    const dialog = await openAdjust();
    fireEvent.click(within(dialog).getByRole("button", { name: "Sua média: R$ 577" }));
    expect(within(dialog).getByLabelText("Novo limite mensal")).toHaveValue("577,00");
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: ADJUST })).toBeNull());
    expect(log.filter((l) => l.call === "PUT month-limit").map((l) => l.body)).toEqual([{ amount: 577 }]);
  });

  it("sem média no aviso a pílula não aparece", async () => {
    serve();
    const sem = { ...LAZER, budget: { ...LAZER.budget, average: null } };
    server.use(http.get("*/v1/overview/alerts", () => HttpResponse.json({
      organization_id: "org", as_of_date: "2026-04-15", period_start: "2026-04-01", period_end: "2026-04-30", days_remaining: 16,
      alerts: [sem], counts: { urgent: 0, attention: 1, on_track: 0 }, highest_budget_usage_percent: 86,
    })));
    await renderDash();
    const dialog = await openAdjust();
    expect(within(dialog).queryByRole("button", { name: /Sua média/ })).toBeNull();
  });

  it("salvar sem mexer no campo grava o limite atual (campo pré-preenchido)", async () => {
    const { log } = serve();
    await renderDash();
    const dialog = await openAdjust();
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: ADJUST })).toBeNull());
    expect(log.filter((l) => l.call === "PUT month-limit").map((l) => l.body)).toEqual([{ amount: 600 }]);
  });

  it("Cancelar não grava nada nem relê os avisos", async () => {
    const { log } = serve();
    await renderDash();
    const dialog = await openAdjust();
    const readsBefore = log.filter((l) => l.call === "GET alerts").length;
    writeLimit(dialog, "999");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog", { name: ADJUST })).toBeNull();
    expect(screen.getByTestId("alert-limit")).toHaveTextContent("R$ 600");
    expect(log.filter((l) => l.call === "PUT month-limit" || l.call === "PATCH budget")).toEqual([]);
    expect(log.filter((l) => l.call === "GET alerts")).toHaveLength(readsBefore);
  });

  it("Esc fecha só a janela (a gaveta continua) e não grava", async () => {
    const { log } = serve();
    await renderDash();
    const dialog = await openAdjust();
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: ADJUST })).toBeNull();
    expect(screen.getByTestId("alert-detail")).toBeInTheDocument();
    expect(log.some((l) => l.call === "PUT month-limit" || l.call === "PATCH budget")).toBe(false);
  });

  it("valor inválido (zero ou texto) não deixa salvar", async () => {
    serve();
    await renderDash();
    const dialog = await openAdjust();
    for (const v of ["0", "abc", ""]) {
      writeLimit(dialog, v);
      expect(within(dialog).getByRole("button", { name: "Salvar" })).toBeDisabled();
    }
    writeLimit(dialog, "1");
    expect(within(dialog).getByRole("button", { name: "Salvar" })).toBeEnabled();
  });

  it("se a gravação falha, a janela fica aberta com o aviso e o limite não muda", async () => {
    const { log } = serve({ putStatus: 500 });
    await renderDash();
    const dialog = await openAdjust();
    writeLimit(dialog, "700");
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Não foi possível salvar. Tente de novo.");
    expect(screen.getByRole("dialog", { name: ADJUST })).toBeInTheDocument();
    expect(screen.getByTestId("alert-limit")).toHaveTextContent("R$ 600");
    expect(log.filter((l) => l.call === "PUT month-limit")).toHaveLength(1);
    // Dá para tentar de novo.
    expect(within(dialog).getByRole("button", { name: "Salvar" })).toBeEnabled();
  });

  it("sem orçamento da categoria (ou com a leitura fora do ar) o botão não aparece", async () => {
    serve({ budgets: "none" });
    await renderDash();
    fireEvent.click(screen.getByTestId("alerts-card"));
    const detail = await screen.findByTestId("alert-detail");
    await within(detail).findByRole("button", { name: "Ver lançamentos de Lazer" });
    await new Promise((r) => setTimeout(r, 0));
    expect(within(detail).queryByRole("button", { name: "Ajustar orçamento" })).toBeNull();
    cleanup();
    serve({ budgets: "down" });
    await renderDash();
    fireEvent.click(screen.getByTestId("alerts-card"));
    const detail2 = await screen.findByTestId("alert-detail");
    await within(detail2).findByRole("button", { name: "Ver lançamentos de Lazer" });
    await new Promise((r) => setTimeout(r, 0));
    expect(within(detail2).queryByRole("button", { name: "Ajustar orçamento" })).toBeNull();
  });

  it("'Ajustar orçamento' vem antes de 'Ver lançamentos' no detalhe", async () => {
    serve();
    await renderDash();
    fireEvent.click(screen.getByTestId("alerts-card"));
    const detail = await screen.findByTestId("alert-detail");
    await within(detail).findByRole("button", { name: "Ajustar orçamento" });
    const actions = within(within(detail).getByTestId("alert-actions")).getAllByRole("button").map(norm);
    expect(actions).toEqual(["Ajustar orçamento", "Ver lançamentos de Lazer"]);
  });

  it("no celular a decisão vem em folha, com 'Daqui em diante' e teclado numérico", async () => {
    const { log } = serve();
    await renderDash({ stateCtrl: { mounted: true, isMobile: true } });
    const dialog = await openAdjust();
    expect(norm(dialog)).toContain("Hoje: R$ 600 · gasto em abril: R$ 516");
    expect(within(dialog).getAllByRole("radio").map((r) => r.closest("label").textContent)).toEqual(["Só abril", "Daqui em diante"]);
    const field = within(dialog).getByLabelText("Novo limite mensal");
    expect(field).toHaveAttribute("inputmode", "decimal");
    writeLimit(dialog, "800");
    fireEvent.click(within(dialog).getByRole("radio", { name: "Daqui em diante" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: ADJUST })).toBeNull());
    expect(log.filter((l) => l.call === "PATCH budget").map((l) => l.body)).toEqual([{ amount: 800 }]);
  });
});
