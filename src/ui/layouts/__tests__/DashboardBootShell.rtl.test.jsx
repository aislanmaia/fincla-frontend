// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DashboardBootShell } from "../DashboardBootShell.jsx";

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

afterEach(cleanup);

describe("casca da sessão na Visão Geral", () => {
  it("mostra a sidebar, a barra global e o esqueleto da página, no lugar de 'Carregando sua sessão'", () => {
    render(<DashboardBootShell isMobile={false} />);
    expect(screen.getByTestId("dashboard-boot-shell")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Visão Geral/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Nova transação/ })).toBeTruthy();
    expect(screen.queryByText(/Carregando sua sess/)).toBeNull();
    // as seções da página, já nas medidas finais, em carregamento
    expect(screen.getByTestId("alerts-skeleton")).toBeTruthy();
    expect(screen.getByTestId("where-it-went-skeleton")).toBeTruthy();
    expect(screen.getByTestId("recent-transactions-skeleton")).toBeTruthy();
    expect(screen.getByTestId("upcoming-14-days-skeleton")).toBeTruthy();
    expect(screen.getByTestId("rhythm-skeleton")).toBeTruthy();
  });

  it("nunca mostra onboarding, vazio ou travessão enquanto a sessão carrega", () => {
    render(<DashboardBootShell isMobile={false} />);
    expect(screen.queryByTestId("dashboard-empty-state")).toBeNull();
    // só a região da página (a sidebar e a barra global não são dado)
    const page = screen.getByTestId("alerts-skeleton").closest(".fincla-scroll");
    expect(page.textContent).not.toMatch(/Nenhuma|Ainda sem lançamentos|—/);
  });

  it("a barra da renda é esqueleto (a renda declarada ainda não chegou): nada de 'Informe sua renda'", () => {
    render(<DashboardBootShell isMobile={false} />);
    expect(screen.queryByTestId("overview-income-invite")).toBeNull();
    expect(screen.queryByText(/Informe sua renda/)).toBeNull();
  });

  it("sem formato guardado (1ª visita), a frase do topo já reserva a linha dela no computador: ela quase sempre existe", () => {
    render(<DashboardBootShell isMobile={false} />);
    expect(screen.getByTestId("overview-statement-skeleton")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Notificações" })).toBeTruthy(); // a barra do computador está aqui (e no celular não)
    expect(screen.queryByTestId("mobile-top-bar")).toBeNull();
  });

  it("no celular não há sidebar fixa, e o esqueleto continua", () => {
    render(<DashboardBootShell isMobile />);
    expect(screen.queryByRole("button", { name: /Relatórios/ })).toBeNull();
    // o topo do celular é a barra nativa "Início" (título grande da tela, barra compacta ao rolar), nunca a do computador
    const top = screen.getByTestId("mobile-top-bar");
    expect(top.textContent).toContain("Início");
    expect(screen.queryByRole("button", { name: "Notificações" })).toBeNull();
    // a barra de baixo do celular já está no lugar (o app real a mostra)
    expect(screen.getByRole("button", { name: /Início/ })).toBeTruthy();
    // o botão de ação do estado entra no fim do card: o esqueleto já reserva a linha dele (era +48 px na 1ª visita)
    expect(screen.getByTestId("overview-mobile-action-skeleton")).toBeTruthy();
    expect(screen.getByTestId("where-it-went-skeleton")).toBeTruthy();
  });
});
