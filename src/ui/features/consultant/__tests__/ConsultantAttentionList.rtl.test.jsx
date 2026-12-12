// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConsultantAttentionList } from "../ConsultantAttentionList.jsx";

afterEach(cleanup);

const client = {
  organization_id: "org-1",
  organization_name: "Org 1",
  client_name: "Diego Albuquerque",
  main_situation: "Gasto maior que a renda",
  current_balance: -1200,
  risk_score: 88,
};

describe("<ConsultantAttentionList>", () => {
  it("lists at-risk clients with situation, count, and a disabled 'Avaliar' when no handler is given", () => {
    render(<ConsultantAttentionList clients={[client]} total={1} base={10} loadedOk />);
    expect(screen.getByText("Diego Albuquerque")).toBeInTheDocument();
    expect(screen.getByText(/Gasto maior que a renda/)).toBeInTheDocument();
    expect(screen.getByText("1 de 10")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Avaliar/ })).toBeDisabled();
  });

  it("fires onEvaluate for the client when the handler is provided", () => {
    const onEvaluate = vi.fn();
    const onOpenClient = vi.fn();
    render(
      <ConsultantAttentionList clients={[client]} total={1} base={10} loadedOk
        onEvaluate={onEvaluate} onOpenClient={onOpenClient} />
    );
    const avaliar = screen.getByRole("button", { name: /Avaliar/ });
    expect(avaliar).toBeEnabled();
    fireEvent.click(avaliar);
    expect(onEvaluate).toHaveBeenCalledWith(client);
    expect(onOpenClient).not.toHaveBeenCalled();
  });

  it("keeps 'Avaliar' locked when the plan lacks consultant_ai", () => {
    const onEvaluate = vi.fn();
    render(
      <ConsultantAttentionList clients={[client]} total={1} base={10} loadedOk
        onEvaluate={onEvaluate} evaluateLocked />
    );
    const avaliar = screen.getByRole("button", { name: /Avaliar/ });
    expect(avaliar).toBeDisabled();
    fireEvent.click(avaliar);
    expect(onEvaluate).not.toHaveBeenCalled();
  });

  it("shows the all-clear empty state when loaded ok with no clients", () => {
    render(<ConsultantAttentionList clients={[]} total={0} base={5} loadedOk />);
    expect(screen.getByText("Tudo sob controle")).toBeInTheDocument();
    expect(screen.getByText("0 alertas")).toBeInTheDocument();
  });

  it("shows a loading state before the first successful load", () => {
    render(<ConsultantAttentionList clients={[]} total={0} base={0} loadedOk={false} />);
    expect(screen.getByText("Carregando…")).toBeInTheDocument();
    expect(screen.queryByText("Tudo sob controle")).not.toBeInTheDocument();
    expect(screen.queryByText("0 alertas")).not.toBeInTheDocument();
  });

  it("shows an error state (not the all-clear) when the first fetch failed", () => {
    render(<ConsultantAttentionList clients={[]} total={0} base={4} loadedOk={false} error="boom" />);
    expect(screen.getByText("Não foi possível carregar")).toBeInTheDocument();
    expect(screen.queryByText("Tudo sob controle")).not.toBeInTheDocument();
  });

  it("keeps the all-clear on a transient refetch error over a healthy empty base", () => {
    render(<ConsultantAttentionList clients={[]} total={0} base={5} loadedOk error="blip" />);
    expect(screen.getByText("Tudo sob controle")).toBeInTheDocument();
    expect(screen.queryByText("Não foi possível carregar")).not.toBeInTheDocument();
  });

  it("opens the client report from the 'Abrir relatório' action", () => {
    const onOpenClient = vi.fn();
    render(<ConsultantAttentionList clients={[client]} total={1} base={10} loadedOk onOpenClient={onOpenClient} />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir relatório" }));
    expect(onOpenClient).toHaveBeenCalledWith("org-1");
  });

  it("opens a client with a late debt installment straight on the Dívidas tab", () => {
    const onOpenClient = vi.fn();
    const late = { ...client, late_debt_installments: 1 };
    render(<ConsultantAttentionList clients={[late]} total={1} base={10} loadedOk onOpenClient={onOpenClient} />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir relatório" }));
    expect(onOpenClient).toHaveBeenCalledWith("org-1", "debts");
  });

  it("calls onViewAll from the footer 'Ver todos os clientes'", () => {
    const onViewAll = vi.fn();
    render(<ConsultantAttentionList clients={[client]} total={1} base={10} loadedOk onViewAll={onViewAll} />);
    fireEvent.click(screen.getByRole("button", { name: /Ver todos os clientes/ }));
    expect(onViewAll).toHaveBeenCalled();
  });

  describe("clientes incertos", () => {
    const uncertain = {
      organization_id: "org-2", organization_name: "Org 2", client_name: "Marta Valente", risk_score: 0, uncertain: true,
      main_situation: "debt_incomplete: conta de dívidas incompleta (piso 20%, limite 70%)", current_balance: 3200,
    };
    const confirmed = { ...client, uncertain: false };

    it("mostra o selo neutro e o texto, nunca o código técnico nem o alerta vermelho", () => {
      const { container } = render(<ConsultantAttentionList clients={[uncertain]} total={1} base={10} loadedOk />);
      expect(screen.getByTestId("uncertain-badge").textContent).toBe("Incerto");
      expect(screen.getByText("Alguma dívida ficou fora da conta; o comprometimento pode ser maior")).toBeInTheDocument();
      expect(container.textContent).not.toContain("debt_incomplete");
      expect(container.textContent).not.toContain("piso 20%");
      // o ícone de alerta vermelho só existe nos riscos confirmados
      expect(container.querySelector('svg[stroke="#DC2626"], [color="#DC2626"]')).toBeNull();
    });

    it("confirmado continua igual (situação em vermelho, sem selo)", () => {
      const { container } = render(<ConsultantAttentionList clients={[confirmed]} total={1} base={10} loadedOk />);
      expect(screen.getByText(/Gasto maior que a renda/)).toBeInTheDocument();
      // prova de que o seletor do ícone vermelho enxerga o alerta confirmado
      expect(container.querySelector('svg[stroke="#DC2626"]')).not.toBeNull();
      expect(screen.queryByTestId("uncertain-badge")).toBeNull();
    });

    it("conta os incertos à parte e mantém a ordem recebida", () => {
      render(<ConsultantAttentionList clients={[confirmed, uncertain]} total={2} base={10} loadedOk />);
      expect(screen.getByText("Ordenados pela gravidade do alerta · 1 incerto")).toBeInTheDocument();
      const names = screen.getAllByText(/Diego Albuquerque|Marta Valente/).map((n) => n.textContent);
      expect(names).toEqual(["Diego Albuquerque", "Marta Valente"]);
    });

    it("sem incertos, o subtítulo não cita contagem", () => {
      render(<ConsultantAttentionList clients={[confirmed]} total={1} base={10} loadedOk />);
      expect(screen.getByText("Ordenados pela gravidade do alerta")).toBeInTheDocument();
    });
  });
});

describe("<ConsultantAttentionList> parcela de dívida atrasada", () => {
  const lateOnly = {
    organization_id: "org-2",
    organization_name: "Org 2",
    client_name: "Beto Lima",
    main_situation: "debt_late: parcela de Carro venceu em 05/11 e mais 1",
    current_balance: 0,
    risk_score: 0,
    uncertain: false,
    late_debt_installments: 2,
    first_late_debt: { debt_id: "d1", debt_name: "Carro", due_date: "2026-11-05", amount: 612.4 },
  };

  it("shows the badge and the sentence, never the raw prefix", () => {
    const { container } = render(<ConsultantAttentionList clients={[lateOnly]} total={1} base={3} loadedOk />);
    expect(screen.getByTestId("late-debt-badge")).toHaveTextContent("Parcela atrasada");
    expect(screen.getByText("Parcela de Carro venceu em 05/11 e mais 1")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/debt_late/);
  });

  it("says just the one installment when there is no more", () => {
    render(<ConsultantAttentionList clients={[{ ...lateOnly, late_debt_installments: 1 }]} total={1} base={3} loadedOk />);
    expect(screen.getByText("Parcela de Carro venceu em 05/11")).toBeInTheDocument();
  });

  it("on a confirmed-risk client keeps the risk text, drops the backend suffix and adds the badge + sentence", () => {
    const risky = {
      ...lateOnly,
      risk_score: 50,
      main_situation: "gasto > renda em 3 meses consecutivos; parcela atrasada: Carro (venceu 05/11)",
      late_debt_installments: 1,
    };
    const { container } = render(<ConsultantAttentionList clients={[risky]} total={1} base={3} loadedOk />);
    expect(screen.getByText(/gasto > renda em 3 meses consecutivos/)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/parcela atrasada:/);
    expect(screen.getByTestId("late-debt-badge")).toBeInTheDocument();
    expect(screen.getByText("Parcela de Carro venceu em 05/11")).toBeInTheDocument();
  });

  it("a client without late installments has no badge", () => {
    render(<ConsultantAttentionList clients={[client]} total={1} base={3} loadedOk />);
    expect(screen.queryByTestId("late-debt-badge")).toBeNull();
  });
});

describe("<ConsultantAttentionList> atrasado e incerto", () => {
  it("shows both badges and the late sentence, never the raw code", () => {
    const both = {
      organization_id: "org-3",
      client_name: "Caio Reis",
      main_situation: "debt_late: parcela de Carro venceu em 05/11",
      current_balance: 0,
      risk_score: 0,
      uncertain: true,
      late_debt_installments: 1,
      first_late_debt: { debt_id: "d1", debt_name: "Carro", due_date: "2026-11-05", amount: 1 },
    };
    const { container } = render(<ConsultantAttentionList clients={[both]} total={1} base={3} loadedOk />);
    expect(screen.getByTestId("late-debt-badge")).toBeInTheDocument();
    expect(screen.getByTestId("uncertain-badge")).toBeInTheDocument();
    expect(screen.getByText("Parcela de Carro venceu em 05/11")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/debt_late/);
  });
});
