/** @vitest-environment jsdom */

import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";

/**
 * "Criar orçamento para X" do detalhe do aviso: `fc_add=1` + `fc_category=<id>` abre a criação com a categoria
 * escolhida e o limite sugerido. Hook de dados REAL; o dublê fica nos leitores da API.
 */
let mockSearch = {};
const navigateMock = vi.fn();
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigateMock, useSearch: () => mockSearch }));
vi.mock("../../features/budgets/BudgetHistoryChart.jsx", () => ({ BudgetHistoryChart: () => null }));
vi.mock("../../../api/organizations", () => ({ getOrganization: vi.fn(() => Promise.resolve({ id: "org-1", base_currency: "BRL" })) }));

const tag = (id, name) => ({ id, name, tag_type: { name: "categoria" }, sort_order: 1 });
vi.mock("../../data/budgetsAdapter.js", async (importOriginal) => ({
  ...(await importOriginal()),
  listBudgetsForUi: () => Promise.resolve({ budgets: [] }),
  listBudgetCategoryChoicesForUi: () => Promise.resolve([tag("t-food", "Alimentação"), tag("t-fun", "Lazer")]),
  listBudgetHistoryForUi: () => Promise.resolve({ months: [] }),
}));

import { OrcamentosPage } from "../OrcamentosPage.jsx";

afterEach(() => { cleanup(); vi.clearAllMocks(); mockSearch = {}; });
const page = () => render(<OrcamentosPage organizationId="org-1" dataMode="live" />);

describe("Orçamentos — criação aberta com a categoria do aviso", () => {
  it("abre 'Novo Orçamento' com a categoria escolhida, o campo de limite aparece e a URL é limpa", async () => {
    mockSearch = { fc_add: "1", fc_category: "t-food" };
    page();
    expect(await screen.findByText("Selecione a categoria")).toBeInTheDocument();
    expect(await screen.findByText(/Limite mensal — Alimentação/)).toBeInTheDocument();
    expect(screen.getByLabelText("Limite mensal")).toHaveValue("1200"); // o limite sugerido da categoria
    const search = navigateMock.mock.calls[0][0].search({ fc_add: "1", fc_category: "t-food", x: 1 });
    expect(search).toEqual({ x: 1 });
  });

  it("sem categoria no link, abre a criação sem escolher nada (como antes)", async () => {
    mockSearch = { fc_add: "1" };
    page();
    expect(await screen.findByText("Selecione a categoria")).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText("Lazer").length).toBeGreaterThan(0));
    expect(screen.queryByText(/Limite mensal —/)).toBeNull();
  });

  it("categoria que já tem orçamento (fora das escolhas): abre a criação sem escolher", async () => {
    mockSearch = { fc_add: "1", fc_category: "t-gone" };
    page();
    expect(await screen.findByText("Selecione a categoria")).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText("Lazer").length).toBeGreaterThan(0));
    expect(screen.queryByText(/Limite mensal —/)).toBeNull();
  });
});
