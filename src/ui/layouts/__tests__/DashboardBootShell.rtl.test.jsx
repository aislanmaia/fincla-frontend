// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DashboardBootShell } from "../DashboardBootShell.jsx";
import { FirstStepsSlot } from "../../features/onboarding/FirstStepsSlot.jsx";
import { widthBucket, writeHeight, writeShape } from "../../features/dashboard/dashboardShape.js";
import { viewedClientStore } from "../../features/clientView/viewedClientStore.js";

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
    expect(screen.getByText("Buscar ou navegar…")).toBeTruthy(); // a barra do computador está aqui (e no celular não)
    expect(screen.queryByTestId("mobile-top-bar")).toBeNull();
  });

  it("no celular não há sidebar fixa, e o esqueleto continua", () => {
    render(<DashboardBootShell isMobile />);
    expect(screen.queryByRole("button", { name: /Relatórios/ })).toBeNull();
    // o topo do celular é a barra nativa "Início" (título grande da tela, barra compacta ao rolar), nunca a do computador
    const top = screen.getByTestId("mobile-top-bar");
    expect(top.textContent).toContain("Início");
    expect(screen.queryByText("Buscar ou navegar…")).toBeNull();
    // a barra de baixo do celular já está no lugar (o app real a mostra)
    expect(screen.getByRole("button", { name: /Início/ })).toBeTruthy();
    // o botão de ação do estado entra no fim do card: o esqueleto já reserva a linha dele (era +48 px na 1ª visita)
    expect(screen.getByTestId("overview-mobile-action-skeleton")).toBeTruthy();
    expect(screen.getByTestId("where-it-went-skeleton")).toBeTruthy();
  });

  // Sobra do pacote 1 (revisão r3): quem tinha o "Primeiros passos" na última visita não vê a página descer depois da casca.
  describe("reserva do 'Primeiros passos'", () => {
    beforeEach(() => localStorage.clear());

    it("com o bloco guardado para a organização da última visita, a casca reserva a altura dele, e o app (1º quadro, onboardingData ainda nulo) reserva a MESMA", () => {
      localStorage.setItem("fincla_active_org_id", "org-fs");
      writeShape("org-fs", { hasFirstSteps: true });
      writeHeight("org-fs", `first-steps:${widthBucket()}`, 66);
      const shell = render(<DashboardBootShell isMobile={false} />);
      const inShell = screen.getByTestId("first-steps-reserve");
      expect(inShell.style.height).toBe("66px");
      // a reserva vem ANTES do esqueleto da página
      expect(inShell.compareDocumentPosition(screen.getByTestId("alerts-skeleton")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      shell.unmount();

      render(<FirstStepsSlot organizationId="org-fs" activeSegment="dashboard" onboardingData={null} dismissed={false} probe={{ loaded: false }} />);
      expect(screen.getByTestId("first-steps-reserve").style.height).toBe("66px");
    });

    it("sem bloco na última visita (ou sem organização guardada) a casca não reserva nada", () => {
      render(<DashboardBootShell isMobile={false} />);
      expect(screen.queryByTestId("first-steps-reserve")).toBeNull();
      cleanup();
      localStorage.setItem("fincla_active_org_id", "org-sem");
      writeShape("org-sem", { hasFirstSteps: false });
      render(<DashboardBootShell isMobile={false} />);
      expect(screen.queryByTestId("first-steps-reserve")).toBeNull();
    });
  });
});

describe("casca da sessão ao recarregar na visão do cliente", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => viewedClientStore.clear());

  it.each([[false], [true]])("nada se lança (celular: %s) e não há 'Primeiros passos' da conta pessoal", (isMobile) => {
    viewedClientStore.write({ organizationId: "org-cliente", clientName: "Camila" });
    localStorage.setItem("fincla_active_org_id", "org-fs");
    for (const org of ["org-fs", "org-cliente"]) {
      writeShape(org, { hasFirstSteps: true });
      writeHeight(org, `first-steps:${widthBucket()}`, 66);
    }
    render(<DashboardBootShell isMobile={isMobile} />);
    expect(screen.getByRole("button", { name: /Nova transação/ }).disabled).toBe(true);
    expect(screen.queryByTestId("first-steps-reserve")).toBeNull();
  });

  it("sem cliente escolhido o botão continua como antes", () => {
    render(<DashboardBootShell isMobile={false} />);
    expect(screen.getByRole("button", { name: /Nova transação/ }).disabled).toBe(false);
  });
});
