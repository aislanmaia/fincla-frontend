// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConsultantClientCard } from "../ConsultantClientCard.jsx";

const client = {
  organization_id: "org-1",
  organization_name: "Família Silva",
  client_name: "Mariana Costa",
  health: 46,
  balance: "-3000.00",
  savings_pct: -10,
  debt_pct: 70,
  trend: "down",
  last_active: "2026-06-28",
  patrimonio: "8000.00",
};

afterEach(cleanup);

describe("<ConsultantClientCard>", () => {
  it("mostra nome, org, mini-stats e o selo de risco", () => {
    render(<ConsultantClientCard client={client} onOpenClient={() => {}} />);
    expect(screen.getByText("Mariana Costa")).toBeInTheDocument();
    expect(screen.getByText("Família Silva")).toBeInTheDocument();
    expect(screen.getByText("Patrimônio")).toBeInTheDocument();
    expect(screen.getByText("Comprom.")).toBeInTheDocument();
    // health 46 → faixa "Atenção" (RiskBadge)
    expect(screen.getByText("Atenção")).toBeInTheDocument();
  });

  it("debt_pct_complete === false mostra o piso com ≥ e a explicação; true ou ausente fica como antes", () => {
    const { rerender } = render(<ConsultantClientCard client={{ ...client, debt_pct: 59.1, debt_pct_complete: false }} onOpenClient={() => {}} />);
    expect(screen.getByText("≥ 59.1%")).toBeInTheDocument();
    expect(screen.getByTitle("Alguma dívida ficou fora da conta (outra moeda ou sem cálculo)")).toBeInTheDocument();
    rerender(<ConsultantClientCard client={{ ...client, debt_pct: 59.1, debt_pct_complete: true }} onOpenClient={() => {}} />);
    expect(screen.getByText("59.1%")).toBeInTheDocument();
    expect(screen.queryByText(/≥/)).toBeNull();
    rerender(<ConsultantClientCard client={{ ...client, debt_pct: 59.1 }} onOpenClient={() => {}} />);
    expect(screen.getByText("59.1%")).toBeInTheDocument();
  });

  it("é clicável e abre o relatório pela org", () => {
    const onOpenClient = vi.fn();
    render(<ConsultantClientCard client={client} onOpenClient={onOpenClient} />);
    fireEvent.click(screen.getByText("Mariana Costa"));
    expect(onOpenClient).toHaveBeenCalledWith("org-1");
  });

  it("cliente pendente mostra a ação 'gerar novo link' e chama onRegenerate", () => {
    const onRegenerate = vi.fn();
    render(<ConsultantClientCard client={{ ...client, pending_activation: true }} onOpenClient={() => {}} onRegenerate={onRegenerate} />);
    fireEvent.click(screen.getByRole("button", { name: /gerar novo link/i }));
    expect(onRegenerate).toHaveBeenCalledWith("org-1");
  });

  it("cliente não-pendente não mostra a ação de gerar link", () => {
    render(<ConsultantClientCard client={client} onOpenClient={() => {}} onRegenerate={() => {}} />);
    expect(screen.queryByRole("button", { name: /gerar novo link/i })).not.toBeInTheDocument();
  });

  it("sem onEvaluate, 'Avaliar com IA' fica desabilitado e não abre o relatório", () => {
    const onOpenClient = vi.fn();
    render(<ConsultantClientCard client={client} onOpenClient={onOpenClient} />);
    const avaliar = screen.getByRole("button", { name: /Avaliar com IA/ });
    expect(avaliar).toBeDisabled();
    fireEvent.click(avaliar);
    expect(onOpenClient).not.toHaveBeenCalled();
  });

  it("com onEvaluate, 'Avaliar com IA' dispara a avaliação sem abrir o relatório", () => {
    const onOpenClient = vi.fn();
    const onEvaluate = vi.fn();
    render(<ConsultantClientCard client={client} onOpenClient={onOpenClient} onEvaluate={onEvaluate} />);
    const avaliar = screen.getByRole("button", { name: /Avaliar com IA/ });
    expect(avaliar).toBeEnabled();
    fireEvent.click(avaliar);
    expect(onEvaluate).toHaveBeenCalledWith(client);
    // O clique não pode borbulhar para o card, que navegaria para o relatório.
    expect(onOpenClient).not.toHaveBeenCalled();
  });

  it("com evaluateLocked, o botão trava e explica que é do plano Pro", () => {
    const onEvaluate = vi.fn();
    render(<ConsultantClientCard client={client} onEvaluate={onEvaluate} evaluateLocked />);
    const avaliar = screen.getByRole("button", { name: /Avaliar com IA/ });
    expect(avaliar).toBeDisabled();
    expect(avaliar).toHaveAttribute("title", expect.stringContaining("plano Pro"));
    fireEvent.click(avaliar);
    expect(onEvaluate).not.toHaveBeenCalled();
  });

  it("cliente incerto: selo 'Incerto' no lugar do alerta, sem o código técnico; confirmado segue com o texto", () => {
    const { container, rerender } = render(<ConsultantClientCard client={client} riskUncertain onOpenClient={() => {}} />);
    expect(screen.getByTestId("uncertain-badge").textContent).toBe("Incerto");
    expect(container.textContent).not.toContain("debt_incomplete");
    rerender(<ConsultantClientCard client={client} riskAlert="Gasto maior que a renda" onOpenClient={() => {}} />);
    expect(screen.getByText("Gasto maior que a renda")).toBeInTheDocument();
    expect(screen.queryByTestId("uncertain-badge")).toBeNull();
  });
});

describe("<ConsultantClientCard> parcela atrasada", () => {
  it("shows the danger badge with the sentence as the tooltip, never a raw code", () => {
    const { container } = render(
      <ConsultantClientCard client={client} onOpenClient={() => {}} riskLate riskLateText="Parcela de Carro venceu em 05/11" />,
    );
    expect(screen.getByTestId("late-debt-badge")).toHaveTextContent("Parcela atrasada");
    expect(screen.getByTitle("Parcela de Carro venceu em 05/11")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/debt_late/);
  });

  it("has no badge by default", () => {
    render(<ConsultantClientCard client={client} onOpenClient={() => {}} />);
    expect(screen.queryByTestId("late-debt-badge")).toBeNull();
  });
});
