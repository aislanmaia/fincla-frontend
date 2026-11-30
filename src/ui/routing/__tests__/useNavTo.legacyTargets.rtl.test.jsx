// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const navigate = vi.fn();
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));

import { useNavTo } from "../useNavTo.js";

beforeEach(() => navigate.mockClear());

function navTo() {
  return renderHook(() => useNavTo({ session: { signOut: vi.fn() }, setCenarioId: vi.fn(), onSignOutReset: vi.fn() })).result.current;
}

// Hoje (errado): "budgets"/"goals"/"simulation" deixaram de ser rotas (viraram áreas do Planejamento) e o
// navTo ignorava o clique: "Criar →" do checklist, "Metas"/"Orçamentos" do menu de comandos, "Simular"...
it.each([
  ["budgets", "/planning/budgets"],
  ["goals", "/planning/goals"],
  ["simulation", "/planning/simulator"],
])("navTo(%s) abre %s", (target, to) => {
  navTo()(target);
  expect(navigate).toHaveBeenCalledTimes(1);
  expect(navigate.mock.calls[0][0].to).toBe(to);
});

it("navTo('planning', { area: 'budgets', newBudget, filterCat }) abre /planning/budgets com new=budget e fc_category (Criar orçamento)", () => {
  navTo()("planning", { area: "budgets", newBudget: true, filterCat: "t1" });
  const call = navigate.mock.calls[0][0];
  expect(call.to).toBe("/planning/budgets");
  expect(call.search({})).toMatchObject({ new: "budget", fc_category: "t1" });
});

it("mantém os parâmetros do simulador (abrir já preenchido)", () => {
  navTo()("simulation", { autoOpenModal: true, autoTipo: "despesa_recorrente" });
  const search = navigate.mock.calls[0][0].search({});
  expect(Object.keys(search).length).toBeGreaterThan(0);
});

it("rotas atuais continuam iguais", () => {
  navTo()("transactions");
  expect(navigate.mock.calls[0][0].to).toBe("/transactions");
});

it("navTo('cards', { path }) abre o caminho pedido dentro de Cartões (ex.: a fatura de um cartão)", () => {
  navTo()("cards", { path: "/cards/00000000-0000-4000-8000-000000000001/invoices/2026/11" });
  expect(navigate.mock.calls[0][0].to).toBe("/cards/00000000-0000-4000-8000-000000000001/invoices/2026/11");
  navigate.mockClear();
  navTo()("cards");
  expect(navigate.mock.calls[0][0].to).toBe("/cards");
});

it.each([
  ["/profile/account"],
  ["/cards/../profile"],
  ["/cards/%2e%2e/profile"],
  ["/cards//evil.com"],
  ["/cards/x?next=/profile"],
  ["https://evil.example/cards/x"],
])("navTo('cards', { path: %s }) fora do formato de fatura cai em /cards", (path) => {
  navTo()("cards", { path });
  expect(navigate.mock.calls[0][0].to).toBe("/cards");
});
