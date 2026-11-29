/** @vitest-environment jsdom */

import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { AlertsDrawer } from "../AlertsDrawer.jsx";

afterEach(cleanup);

const URGENT = { id: "a1", level: "urgent", type: "budget_exceeded", category: { tag_id: "t1", name: "Delivery" }, budget: { limit: 100, spent: 240, over_by: 140, usage_percent: 240 } };

function open(response) {
  render(<AlertsDrawer response={response} alertId={null} isMobile={false} onSelect={vi.fn()} onClose={vi.fn()} onNav={vi.fn()} />);
}

const ATT = { id: "a2", level: "attention", type: "budget_near_limit", category: { tag_id: "t2", name: "Lazer" }, budget: { limit: { amount: "600", currency: "BRL" }, spent: { amount: "516", currency: "BRL" }, remaining: { amount: "84", currency: "BRL" }, over_by: null, usage_percent: 86, days_remaining: 10, per_day: { amount: "8", currency: "BRL" } } };
const RESULT = { id: "r1", level: "on_track", type: "result_on_track", result: { income: { amount: "6500", currency: "BRL" }, expenses: { amount: "4420", currency: "BRL" }, result: { amount: "2080", currency: "BRL" } } };
const NO_INCOME = { id: "no_income", level: "urgent", type: "no_income", category: null, budget: null };
const BOM = { level: "on_track", parts: [{ text: "Gastou " }, { text: "R$ 613", bold: true }, { text: " a menos que o previsto até hoje" }] };
const norm = (el) => el.textContent.replace(/\s+/g, " ").trim();

function mount(response, props = {}) {
  const handlers = { onSelect: vi.fn(), onClose: vi.fn(), onNav: vi.fn(), onNewTx: vi.fn() };
  const ui = (alertId) => <AlertsDrawer response={response} alertId={alertId} isMobile={false} {...handlers} {...props} />;
  const utils = render(ui(props.alertId ?? null));
  return { ...handlers, rerender: (alertId) => utils.rerender(ui(alertId)) };
}

describe("AlertsDrawer — lista (F-22, F-28)", () => {
  it("o Em dia aparece sempre: com só um Urgente vem 'Em dia · 0' e nunca afirma que nada pede atenção", () => {
    mount({ as_of_date: "2026-04-15", counts: { urgent: 1, attention: 0, on_track: 0 }, highest_budget_usage_percent: 40, alerts: [URGENT] });
    expect(screen.getByTestId("alerts-group-on_track")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Em dia · 0" })).toBeInTheDocument();
    expect(screen.queryByText("Nada pede atenção hoje")).toBeNull();
    expect(screen.queryByText(/abaixo de 70%/)).toBeNull();
  });

  it("o 'Bom' do ritmo que o card mostra também está na lista, antes do resultado do mês", () => {
    mount({ as_of_date: "2026-04-15", counts: { urgent: 1, attention: 0, on_track: 1 }, alerts: [URGENT, RESULT] }, { rhythm: BOM });
    const rows = within(screen.getByTestId("alerts-group-on_track")).getAllByTestId("alerts-row").map(norm);
    expect(rows).toEqual(["BomGastou R$ 613 a menos que o previsto até hoje", "BomResultado do mês +R$ 2.080"]);
  });

  it("tudo em dia: o positivo do card (orçamentos abaixo de 70%) é repetido no Em dia", () => {
    mount({ as_of_date: "2026-04-15", counts: { urgent: 0, attention: 0, on_track: 1 }, highest_budget_usage_percent: 55, alerts: [RESULT] }, { rhythm: BOM });
    const rows = within(screen.getByTestId("alerts-group-on_track")).getAllByTestId("alerts-row").map(norm);
    expect(rows).toEqual([
      "BomGastou R$ 613 a menos que o previsto até hoje",
      "BomTodos os orçamentos abaixo de 70%",
      "BomResultado do mês +R$ 2.080",
    ]);
  });

  it("só as linhas que têm detalhe são tocáveis (sem botão sem função)", () => {
    mount({ as_of_date: "2026-04-15", counts: { urgent: 0, attention: 0, on_track: 1 }, highest_budget_usage_percent: 55, alerts: [RESULT] }, { rhythm: BOM });
    const rows = screen.getAllByTestId("alerts-row");
    expect(rows.map((r) => r.getAttribute("role"))).toEqual([null, null, "button"]);
    expect(rows.map((r) => within(r).queryByRole("img", { hidden: true }) !== null || r.querySelector("svg") !== null)).toEqual([false, false, true]);
  });

  it("linhas tocáveis respondem ao toque e ao hover (P7: classe fincla-press)", () => {
    mount({ as_of_date: "2026-04-15", counts: { urgent: 1, attention: 0, on_track: 0 }, alerts: [URGENT] });
    expect(screen.getByTestId("alerts-row")).toHaveClass("fincla-press");
  });

  it("tocar numa linha pede o detalhe dela", () => {
    const { onSelect } = mount({ as_of_date: "2026-04-15", counts: { urgent: 1, attention: 0, on_track: 0 }, alerts: [URGENT] });
    fireEvent.click(screen.getByTestId("alerts-row"));
    expect(onSelect).toHaveBeenCalledWith("a1");
  });
});

describe("AlertsDrawer — formato da gaveta (F-24, F-25)", () => {
  const response = { as_of_date: "2026-11-20", counts: { urgent: 0, attention: 1, on_track: 0 }, alerts: [ATT] };

  it("a lista tem título, o subtítulo logo abaixo e o ✕ com borda", () => {
    mount(response);
    expect(screen.getByRole("heading", { level: 2, name: "Avisos de novembro" })).toBeInTheDocument();
    expect(screen.getByText("Toque num aviso para ver o detalhe")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fechar" }).style.width).toBe("40px");
  });

  it("o detalhe não repete o topo: só '‹ Avisos', e o título do aviso tem 20 px", () => {
    mount(response, { alertId: "a2" });
    expect(screen.queryByTestId("alerts-drawer-header")).toBeNull();
    expect(screen.queryByText("Toque num aviso para ver o detalhe")).toBeNull();
    const detail = screen.getByTestId("alert-detail");
    const title = within(detail).getByRole("heading", { level: 3 });
    expect(title).toHaveTextContent("Lazer em 86% do orçamento");
    expect(title.querySelector("span").style.fontSize).toBe("20px");
    expect(within(detail).getByRole("button", { name: "Avisos" })).toBeInTheDocument();
  });
});

describe("AlertsDrawer — lista ↔ detalhe desliza (P3)", () => {
  const response = { as_of_date: "2026-11-20", counts: { urgent: 0, attention: 1, on_track: 0 }, alerts: [ATT] };
  const view = () => screen.getByTestId("alerts-view");

  it("aberta na lista não desliza; ao ir para o detalhe vem da direita; ao voltar, da esquerda", () => {
    const { rerender } = mount(response);
    expect(view()).not.toHaveAttribute("data-dir");
    rerender("a2");
    expect(view()).toHaveAttribute("data-dir", "fwd");
    expect(view()).toContainElement(screen.getByTestId("alert-detail"));
    rerender(null);
    expect(view()).toHaveAttribute("data-dir", "back");
    expect(within(view()).getByTestId("alerts-row")).toBeInTheDocument();
  });

  it("aberta direto no detalhe, o conteúdo não desliza (a gaveta entrando já o carrega)", () => {
    mount(response, { alertId: "a2" });
    expect(view()).not.toHaveAttribute("data-dir");
  });

  it("a rolagem volta ao topo ao trocar de visão", () => {
    const { rerender } = mount(response);
    const body = screen.getByTestId("alerts-drawer-body");
    body.scrollTop = 200;
    rerender("a2");
    expect(body.scrollTop).toBe(0);
  });
});

describe("AlertsDrawer — detalhe de 'sem receita' (F-21)", () => {
  const response = { as_of_date: "2026-11-20", counts: { urgent: 1, attention: 0, on_track: 0 }, alerts: [NO_INCOME] };

  it("não fica vazio: traz a ação 'Registrar receita', que fecha a gaveta e abre o lançamento de receita", () => {
    const { onNewTx, onClose } = mount(response, { alertId: "no_income" });
    const actions = screen.getByTestId("alert-actions");
    expect(within(actions).getAllByRole("button").map(norm)).toEqual(["Registrar receita"]);
    fireEvent.click(within(actions).getByRole("button", { name: "Registrar receita" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onNewTx).toHaveBeenCalledWith({ tipo: "receita" });
  });

  it("sem o gancho de nova transação a ação não aparece", () => {
    mount(response, { alertId: "no_income", onNewTx: undefined });
    expect(screen.queryByTestId("alert-actions")).toBeNull();
  });
});

describe("AlertsDrawer — positivo da lista", () => {
  it("com só um aviso Urgente, não afirma que nada pede atenção", () => {
    open({ as_of_date: "2026-04-15", counts: { urgent: 1, attention: 0, on_track: 0 }, highest_budget_usage_percent: null, alerts: [URGENT] });
    expect(screen.queryByText("Nada pede atenção hoje")).toBeNull();
  });

  it("sem Urgente nem Atenção, mostra o positivo", () => {
    open({ as_of_date: "2026-04-15", counts: { urgent: 0, attention: 0, on_track: 0 }, highest_budget_usage_percent: null, alerts: [] });
    expect(screen.getByText("Nada pede atenção hoje")).toBeInTheDocument();
  });
});
