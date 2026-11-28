/** @vitest-environment jsdom */

import React from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it, expect, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { setupServer } from "msw/node";
import { DashboardPage } from "../DashboardPage.jsx";
import { FAKE_TODAY, balanceSummary, dashboardApi } from "../../../test/fakeDashboardApi.js";

/**
 * API dublada pela rede (MSW): saldo (`/balances/summary`), reserva das metas
 * (`/goals/reserved`) e contas (`/accounts`) são as respostas reais que a tela lê; o
 * cálculo do "disponível" é o do código de produção. Relógio em 15/04/2026.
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

/** `reserved`: o corpo de `GET /goals/reserved` (`null` = a leitura da reserva falhou). */
function serve({ total = 5000, reserved = null } = {}) {
  api = dashboardApi({
    balanceSummary: balanceSummary(total, {
      consolidation: { target_currency: "BRL", rates: [], unavailable: null },
    }),
    reserved,
    accounts: [{ id: "main", name: "Conta", type: "checking", include_in_total: true, initial_balance: 0 }],
  });
  server.resetHandlers(...api.handlers);
}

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

async function renderDash() {
  render(
    <DashboardPage onNav={vi.fn()} stateCtrl={{ mounted: true, isMobile: false }} dataMode="live" organizationId="org-rtl" onNewTx={vi.fn()} />,
  );
  await waitFor(() => {
    expect(screen.queryByText("Carregando resumo…")).toBeNull();
    expect(screen.getByTestId("dashboard-headline-saldo-conta").textContent).toMatch(/\d/);
  });
}

const metas = (amount, name = "Viagem") => ({
  totals: [{ currency: "BRL", amount }],
  by_account: [{ account_id: "main", currency: "BRL", amount }],
  by_goal: [{ goal_id: "g1", name, currency: "BRL", amount }],
});

/**
 * Todo aporte sai de algum lugar (Owner, 2026-11-05). O que fica reservado nas metas
 * continua no saldo do banco, mas a Visão Geral abre pelo que dá para gastar.
 */
describe("DashboardPage — reserva das metas no saldo", () => {

  it("com reserva: abre pelo disponível, mostra o total, a reserva por meta e a sugestão", async () => {
    serve({ total: 5000, reserved: metas(400, "Viagem para o Nordeste") });
    await renderDash();
    const headline = screen.getByTestId("dashboard-headline-saldo-conta");
    expect(headline.textContent).toContain("Disponível para gastar");
    expect(headline.textContent).toMatch(/R\$\s4\.600,00/);
    expect(headline.textContent).toMatch(/de R\$\s5\.000,00 no total/);
    const breakdown = screen.getByTestId("goal-reserve-breakdown");
    expect(breakdown.textContent).toContain("Reservado em 1 meta");
    expect(breakdown.textContent).toContain("Viagem para o Nordeste");
    expect(breakdown.textContent).toMatch(/Gaste até R\$\s4\.600,00 sem mexer nas suas metas/);
  });

  it("gastos acima do disponível: avisa que o dinheiro das metas está sendo usado", async () => {
    serve({ total: 250, reserved: metas(400) });
    await renderDash();
    expect((await screen.findByTestId("goal-reserve-breakdown")).textContent).toMatch(/usando R\$\s150,00 do dinheiro das metas/);
  });

  it("total já negativo: o dinheiro das metas foi todo usado — nunca um valor maior que a reserva", async () => {
    serve({ total: -2005.29, reserved: metas(150) });
    await renderDash();
    const text = (await screen.findByTestId("goal-reserve-breakdown")).textContent;
    expect(text).toMatch(/usou todo o dinheiro das metas \(R\$\s150,00\) e está R\$\s2\.005,29 no negativo/);
    expect(text).not.toMatch(/2\.155,29 do dinheiro das metas/);
    // The total keeps its sign: "de R$ 2.005,29" would read as money the account has.
    expect(screen.getByTestId("dashboard-headline-saldo-conta").textContent).toMatch(/de\s[−-]R\$\s2\.005,29 no total/);
  });

  it("total zerado: tudo o que era das metas já foi gasto, sem saldo negativo", async () => {
    serve({ total: 0, reserved: metas(150) });
    await renderDash();
    expect((await screen.findByTestId("goal-reserve-breakdown")).textContent).toMatch(/usando R\$\s150,00 do dinheiro das metas/);
  });

  it("sem reserva (ou leitura de reserva falhou): o cartão fica como sempre foi", async () => {
    serve({ total: 5000, reserved: null });
    await renderDash();
    const headline = screen.getByTestId("dashboard-headline-saldo-conta");
    expect(headline.textContent).toContain("Saldo em conta");
    expect(headline.textContent).toMatch(/R\$\s5\.000,00/);
    expect(screen.queryByTestId("goal-reserve-breakdown")).not.toBeInTheDocument();
  });

  it("o conselho por dia usa o disponível, não o saldo com a reserva dentro", async () => {
    // Sobra do ciclo = 600; saldo 5.000 com 4.940 reservados → disponível 60.
    serve({ total: 5000, reserved: metas(4940) });
    await renderDash();
    await screen.findByTestId("goal-reserve-breakdown");
    const dias = 16; // de 15/04 até o fim do mês
    const esperado = `R$ ${Math.round(60 / dias).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const insight = screen.getByTestId("dashboard-insight-quantias").parentElement;
    expect(insight.textContent.replace(/\u00a0/g, " ")).toContain(`${esperado}/dia`);
  });
});
