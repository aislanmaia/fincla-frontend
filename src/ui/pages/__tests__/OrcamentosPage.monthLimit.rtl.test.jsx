/** @vitest-environment jsdom */

import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

/**
 * #377 (pendência do review da #582): com um ajuste de mês ativo, `amount` é o limite do MÊS e
 * `base_amount` o normal. Editar e salvar sem mexer não pode transformar o ajuste em limite de
 * todos os meses. O hook de dados e o mapeamento rodam de verdade; o dublê está no limite HTTP.
 */
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn(), useSearch: () => ({}) }));
vi.mock("../../features/budgets/BudgetHistoryChart.jsx", () => ({ BudgetHistoryChart: () => null }));
vi.mock("../../../api/organizations", () => ({
  getOrganization: vi.fn(() => Promise.resolve({ id: "org-1", base_currency: "BRL" })),
}));

const updateBudgetMock = vi.fn(() => Promise.resolve({}));
vi.mock("../../data/budgetsAdapter.js", async (importOriginal) => ({
  ...(await importOriginal()),
  listBudgetsForUi: () => Promise.resolve({
    budgets: [{
      id: "b1", tag_id: "t1", tag_name: "Moradia", amount: "800.00", base_amount: "1500.00",
      month_limit: { month: "2026-04", amount: "800.00" }, spent_amount: "300.00",
      remaining_amount: "500.00", currency: "BRL", status: "ok", period_type: "monthly", is_active: true,
    }],
  }),
  listBudgetCategoryChoicesForUi: () => Promise.resolve([]),
  listBudgetHistoryForUi: () => Promise.resolve({ months: [] }),
  updateBudgetForUi: (...args) => updateBudgetMock(...args),
}));

import { OrcamentosPage } from "../OrcamentosPage.jsx";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Orçamentos — editar com ajuste de mês ativo", () => {
  it("preenche o limite NORMAL (1.500,00, não 800,00) e salva sem mexer com o normal, não com o do mês", async () => {
    render(<OrcamentosPage organizationId="org-1" dataMode="live" />);
    fireEvent.click(await screen.findByRole("button", { name: "Editar limite de Moradia" }));
    expect(await screen.findByLabelText("Limite mensal")).toHaveValue("1.500,00");
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(updateBudgetMock).toHaveBeenCalledTimes(1));
    expect(updateBudgetMock).toHaveBeenCalledWith("org-1", "b1", { amount: 1500 });
  });
});
