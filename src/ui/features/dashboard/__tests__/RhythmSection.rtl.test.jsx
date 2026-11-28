/** @vitest-environment jsdom */

import React from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { setupServer } from "msw/node";
import { DashboardPage } from "../../../pages/DashboardPage.jsx";
import { FAKE_TODAY, apiTransaction, dashboardApi } from "../../../../test/fakeDashboardApi.js";
import { RHYTHM_TONE_LIMITS } from "../overviewThresholds.js";

/**
 * Gráfico de ritmo na Visão Geral (#372), com a API dublada por MSW e o recharts de verdade.
 * Relógio: 15/04/2026, dia 15 de 30. Renda 4.800 → o previsto até hoje é R$ 2.400.
 */
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());

const original = { ...RHYTHM_TONE_LIMITS };
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(FAKE_TODAY);
  localStorage.clear();
});
afterEach(() => {
  Object.assign(RHYTHM_TONE_LIMITS, original);
  server.resetHandlers();
  cleanup();
  vi.useRealTimers();
});

const onNav = vi.fn();
function serve(spent) {
  const api = dashboardApi({
    summary: { total_income: 4800, total_expenses: spent, balance: 4800 - spent, total_transactions: 1 },
    transactions: [apiTransaction({ id: "t1", description: "Mercado", value: spent, date: "2026-04-10" })],
  });
  server.resetHandlers(...api.handlers);
}
async function renderDash(spent) {
  serve(spent);
  const view = render(
    <DashboardPage onNav={onNav} stateCtrl={{ mounted: true, isMobile: false }} dataMode="live" organizationId="org-rtl" onNewTx={vi.fn()} />,
  );
  await screen.findByTestId("rhythm-label-spent");
  return view;
}

const LINE = { green: "#059669", amber: "#D97706", red: "#DC2626" };
const spentStroke = (container) => container.querySelector('[data-testid="rhythm-chart"] .recharts-line-curve[stroke]:not([stroke-dasharray])')?.getAttribute("stroke");

describe("RhythmSection — gráfico de ritmo", () => {
  it.each([
    ["abaixo do previsto", 2000, "green"],
    ["até 10 pontos acima", 2700, "amber"],
    ["mais de 10 pontos acima", 3400, "red"],
  ])("a cor da linha, da bolinha e do balão segue o tom do ritmo: %s", async (_n, spent, tone) => {
    const { container } = await renderDash(spent);
    expect(screen.getByTestId("rhythm-chart")).toHaveAttribute("data-tone", tone);
    expect(spentStroke(container)).toBe(LINE[tone]);
    expect(screen.getByTestId("rhythm-dot-spent")).toHaveAttribute("fill", LINE[tone]);
    expect(screen.getByTestId("rhythm-label-spent")).toHaveAttribute("data-fill", { green: "#047857", amber: "#B45309", red: "#B91C1C" }[tone]);
  });

  it("o limite vem da constante única: trocar o valor muda a cor", async () => {
    RHYTHM_TONE_LIMITS.amberUpTo = 25;
    const { container } = await renderDash(3400); // +20,8 pontos
    expect(screen.getByTestId("rhythm-chart")).toHaveAttribute("data-tone", "amber");
    expect(spentStroke(container)).toBe(LINE.amber);
  });

  it("escreve os valores nos rótulos e o eixo em português", async () => {
    const { container } = await renderDash(2000);
    expect(screen.getByTestId("rhythm-label-spent")).toHaveTextContent("Gasto R$ 2.000,00");
    expect(screen.getByTestId("rhythm-label-expected")).toHaveTextContent("Previsto R$ 2.400,00");
    const axis = [...container.querySelectorAll(".recharts-yAxis .recharts-cartesian-axis-tick-value")].map((n) => n.textContent);
    expect(axis).toEqual(["R$ 0", "2 mil", "4 mil"]);
  });

  it("o previsto fica acima e o gasto abaixo quando o previsto é o ponto mais alto", async () => {
    await renderDash(2000);
    const e = Number(screen.getByTestId("rhythm-label-expected").dataset.y);
    const s = Number(screen.getByTestId("rhythm-label-spent").dataset.y);
    expect(e).toBeLessThan(s);
  });

  it("traz a frase do gráfico, sem a legenda separada, e 'Abrir ritmo' leva à tela de Ritmo", async () => {
    await renderDash(2000);
    expect(screen.getByText("Gasto acumulado no mês contra o previsto pela sua renda.")).toBeInTheDocument();
    expect(screen.queryByText("Projeção")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Abrir ritmo" }));
    expect(onNav).toHaveBeenCalledWith("rhythm");
  });
});
