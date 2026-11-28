/** @vitest-environment jsdom */

import React from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { DashboardPage } from "../DashboardPage.jsx";
import { FAKE_TODAY, apiCategory, apiTransaction, dashboardApi } from "../../../test/fakeDashboardApi.js";

/**
 * "Para onde foi" e "Últimas transações" da Visão Geral, com a API dublada por MSW
 * (hook de dados e página de verdade). Prende VALOR e ORDEM.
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

const CATEGORIES = [
  apiCategory({ id: "c-lazer", name: "Lazer e entretenimento", total: 86, color: "#F59E0B" }),
  apiCategory({ id: "c-alim", name: "Alimentação", total: 333.1, color: "#10B981" }),
  apiCategory({ id: "c-trans", name: "Transporte", total: 38.5, color: "#2563EB" }),
  apiCategory({ id: "c-saude", name: "Saúde", total: 54.8, color: "#7C3AED" }),
];

function budget(tagId, amount, extra = {}) {
  return {
    id: `b-${tagId}`,
    organization_id: "org-rtl",
    tag_id: tagId,
    tag_name: "x",
    tag_color: null,
    amount: { amount: String(amount), currency: "BRL" },
    period_type: "monthly",
    is_active: true,
    spent_amount: { amount: "0", currency: "BRL" },
    remaining_amount: { amount: "0", currency: "BRL" },
    usage_percent: 0,
    status: "ok",
    created_at: "2026-01-01T00:00:00",
    updated_at: "2026-01-01T00:00:00",
    start_date: null,
    end_date: null,
    ...extra,
  };
}

function serve({ budgets = [], budgetsDown = false, ...overrides } = {}) {
  const api = dashboardApi(overrides);
  server.resetHandlers(
    http.get("*/v1/budgets", () =>
      budgetsDown
        ? HttpResponse.json({ detail: "fora do ar" }, { status: 503 })
        : HttpResponse.json({
            budgets,
            summary: { total_budgeted: 0, total_spent: 0, total_remaining: 0, budgets_exceeded: 0, budgets_warning: 0, budgets_ok: 0 },
          }),
    ),
    ...api.handlers,
  );
  return api;
}

const props = {
  onNav: vi.fn(),
  stateCtrl: { mounted: true, isMobile: false },
  dataMode: "live",
  organizationId: "org-rtl",
  onNewTx: vi.fn(),
};

async function renderDash() {
  render(<DashboardPage {...props} />);
  await screen.findByTestId("where-it-went");
}

const norm = (el) => el.textContent.replace(/\s+/g, " ").trim();
const rowTexts = (root) => within(root).getAllByTestId("where-row").map(norm);

describe("Para onde foi", () => {
  it("escreve valor e fatia do mês por categoria, do maior para o menor, e o total no topo", async () => {
    serve({ categories: CATEGORIES });
    await renderDash();
    const card = screen.getByTestId("where-it-went");
    await waitFor(() => expect(within(card).getAllByTestId("where-row")).toHaveLength(4));
    expect(rowTexts(card)).toEqual([
      "Alimentação R$ 333,10 · 65%",
      "Lazer e entretenimento R$ 86,00 · 17%",
      "Saúde R$ 54,80 · 11%",
      "Transporte R$ 38,50 · 8%",
    ]);
    expect(norm(within(card).getByTestId("where-total"))).toBe("R$ 512,40 no mês");
    expect(within(card).getByText("Para onde foi")).toBeInTheDocument();
    expect(within(card).queryByText("referência")).toBeNull();
    expect(within(card).queryByText("acima")).toBeNull();
  });

  it("mostra 'R$ x de R$ limite' só na categoria com orçamento; as outras não ganham limite", async () => {
    serve({ categories: CATEGORIES, budgets: [budget("c-alim", 500), budget("c-saude", 80, { is_active: false })] });
    await renderDash();
    const card = screen.getByTestId("where-it-went");
    await waitFor(() => expect(rowTexts(card)[0]).toBe("Alimentação R$ 333,10 de R$ 500,00 · 65%"));
    expect(rowTexts(card).slice(1)).toEqual([
      "Lazer e entretenimento R$ 86,00 · 17%",
      "Saúde R$ 54,80 · 11%",
      "Transporte R$ 38,50 · 8%",
    ]);
  });

  it("com o orçamento fora do ar, segue sem limite (nada inventado)", async () => {
    serve({ categories: CATEGORIES, budgetsDown: true });
    await renderDash();
    const card = screen.getByTestId("where-it-went");
    await waitFor(() => expect(rowTexts(card)).toHaveLength(4));
    expect(rowTexts(card)[0]).toBe("Alimentação R$ 333,10 · 65%");
    expect(card.textContent).not.toMatch(/ de R\$/);
  });

  it("'Detalhes' abre a lista completa; o card mostra só as 5 maiores", async () => {
    const many = [
      ...CATEGORIES,
      apiCategory({ id: "c-7", name: "Moradia", total: 30 }),
      apiCategory({ id: "c-8", name: "Educação", total: 20 }),
      apiCategory({ id: "c-9", name: "Viagens", total: 10 }),
    ];
    serve({ categories: many });
    await renderDash();
    const card = screen.getByTestId("where-it-went");
    await waitFor(() => expect(within(card).getAllByTestId("where-row")).toHaveLength(5));
    expect(within(card).queryByText("Viagens")).toBeNull();

    fireEvent.click(within(card).getByRole("button", { name: /Detalhes/ }));
    const drawer = await screen.findByTestId("where-details-backdrop");
    const names = within(drawer).getAllByTestId("where-row").map((r) => norm(r).split(" R$")[0]);
    expect(names).toEqual(["Alimentação", "Lazer e entretenimento", "Saúde", "Transporte", "Moradia", "Educação", "Viagens"]);
  });
});

describe("Últimas transações", () => {
  it("lista na ordem da API, com a cor e a inicial da categoria no lugar do ícone", async () => {
    serve({
      transactions: [
        apiTransaction({ id: "t1", description: "Farmácia", value: 54.8, date: "2026-04-10", category: "Saúde" }),
        apiTransaction({ id: "t2", description: "Padaria", value: 23.8, date: "2026-04-09", category: "Alimentação" }),
        apiTransaction({ id: "t3", description: "Salário", value: 1000, type: "income", date: "2026-04-08", category: "Salário" }),
      ],
    });
    render(<DashboardPage {...props} />);
    const card = await screen.findByTestId("recent-transactions");
    await waitFor(() => expect(within(card).getAllByTestId("recent-tx-row")).toHaveLength(3));
    const rows = within(card).getAllByTestId("recent-tx-row");
    expect(rows.map((r) => within(r).getByText(/^(Farmácia|Padaria|Salário)$/).textContent.trim())).toEqual([
      "Farmácia",
      "Padaria",
      "Salário",
    ]);
    expect(rows.map((r) => within(r).getByTestId("recent-tx-badge").textContent)).toEqual(["S", "A", "S"]);
    // cor da categoria de verdade (mesma resolução da lista de categorias), nunca emoji
    const saude = within(rows[0]).getByTestId("recent-tx-badge");
    const alim = within(rows[1]).getByTestId("recent-tx-badge");
    expect(saude.style.color).not.toBe("");
    expect(saude.style.color).not.toBe(alim.style.color);
    for (const emoji of ["🧾", "💳", "⚡", "💸"]) expect(card.textContent).not.toContain(emoji);
    expect(norm(rows[0])).toContain("Saúde");
    expect(norm(rows[0])).toContain("R$ 54,80");
  });
});
