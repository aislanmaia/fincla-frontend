/** @vitest-environment jsdom */
/* Cartão de resumo do celular (B7: TX23–TX27, R-TX9, R-TX10, P21). Valores: goldens de `u1_ajustes` (mês comum
   −5.869,87), dezembro (abatimento 49.403,17, Despesas 4.603,23) e novembro (empréstimo 20.000,00, Despesas 350,00). */
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { TransactionsSummaryCardMobile, resultLabel } from "../TransactionsSummaryCardMobile.jsx";
import { fmtValorDaLinha } from "../shared/transactionFormat.js";

afterEach(cleanup);

const NB = " ";
const fmt = (v) => fmtValorDaLinha(v, "BRL");
const dec = { dateStart: "2026-12-01", dateEnd: "2026-12-31", fmt };
const text = (c) => c.textContent;

describe("R-TX10: rótulo do mês", () => {
  it("por extenso, abreviado quando recolhido, e “do período” fora de um mês inteiro", () => {
    expect(resultLabel("2026-12-01", "2026-12-31")).toBe("Resultado de dezembro");
    expect(resultLabel("2026-12-01", "2026-12-31", { short: true })).toBe("Resultado de dez");
    expect(resultLabel("2026-02-01", "2026-02-28")).toBe("Resultado de fevereiro");
    expect(resultLabel("2026-12-05", "2026-12-31")).toBe("Resultado do período");
    expect(resultLabel("2026-11-01", "2026-12-31")).toBe("Resultado do período");
    expect(resultLabel(undefined, undefined)).toBe("Resultado do período");
  });
});

describe("TX23: mês comum", () => {
  it("Resultado −R$ 5.869,87, Receitas +R$ 0,00 e Despesas −R$ 5.869,87, sem linhas de dívida", () => {
    const { container } = render(<TransactionsSummaryCardMobile {...dec} resultado={-5869.87} receita={0} despesa={5869.87} />);
    const t = text(container);
    expect(container.querySelector('[data-spec="TX23"]')).not.toBeNull();
    expect(t).toContain("Resultado de dezembro");
    expect(container.querySelector('[data-spec="TX23-result"]').textContent).toBe(`−R$${NB}5.869,87`);
    expect(t).toContain(`Receitas +R$${NB}0,00`);
    expect(t).toContain(`Despesas −R$${NB}5.869,87`);
    expect(container.querySelector('[data-spec="TX24"]')).toBeNull();
    expect(container.querySelector('[data-spec="TX27"]')).toBeNull();
  });
});

describe("TX24: mês com abatimento (dezembro)", () => {
  it("linha “Abatimento de dívida −R$ 49.403,17”; o Resultado não muda", () => {
    const { container } = render(<TransactionsSummaryCardMobile {...dec} resultado={-4603.23} receita={0} despesa={4603.23} debtPaydown={49403.17} />);
    expect(container.querySelector('[data-spec="TX23-result"]').textContent).toBe(`−R$${NB}4.603,23`);
    const line = container.querySelector('[data-spec="TX24"]');
    expect(line.textContent).toBe(`Abatimento de dívida−R$${NB}49.403,17`);
  });
});

describe("TX27: empréstimo recebido (novembro)", () => {
  const nov = { dateStart: "2026-11-01", dateEnd: "2026-11-30", fmt };
  it("Resultado −R$ 350,00, Receitas R$ 0,00, Despesas R$ 350,00 e “Empréstimo recebido +R$ 20.000,00”", () => {
    const { container } = render(<TransactionsSummaryCardMobile {...nov} resultado={-350} receita={0} despesa={350} received={20000} />);
    const t = text(container);
    expect(t).toContain("Resultado de novembro");
    expect(container.querySelector('[data-spec="TX23-result"]').textContent).toBe(`−R$${NB}350,00`);
    expect(t).toContain(`Despesas −R$${NB}350,00`);
    expect(container.querySelector('[data-spec="TX27"]').textContent).toBe(`Empréstimo recebido+R$${NB}20.000,00`);
    expect(container.querySelector('[data-spec="TX24"]')).toBeNull();
  });
  it("com abatimento e empréstimo: o empréstimo vem abaixo do abatimento", () => {
    const { container } = render(<TransactionsSummaryCardMobile {...dec} resultado={-4603.23} receita={0} despesa={4603.23} debtPaydown={49403.17} received={20000} />);
    const specs = [...container.querySelectorAll('[data-spec="TX24"],[data-spec="TX27"]')].map((n) => n.getAttribute("data-spec"));
    expect(specs).toEqual(["TX24", "TX27"]);
  });
});

describe("R-TX9: sem dado vira “—”, nunca R$ 0,00", () => {
  it("unknown", () => {
    const { container } = render(<TransactionsSummaryCardMobile {...dec} resultado={0} receita={0} despesa={0} debtPaydown={1} received={2} unknown />);
    expect(text(container)).not.toContain("R$");
    expect(container.querySelector('[data-spec="TX23-result"]').textContent).toBe("—");
    expect(container.querySelector('[data-spec="TX24"]').textContent).toBe("Abatimento de dívida—");
  });
});

describe("duas moedas: total nulo, linha à vista como “—”", () => {
  it("showDebtPaydown/showReceived sem total mostram as duas linhas com “—”", () => {
    const { container } = render(<TransactionsSummaryCardMobile {...dec} resultado={-1} receita={0} despesa={1} debtPaydown={null} received={null} showDebtPaydown showReceived />);
    expect(container.querySelector('[data-spec="TX24"]').textContent).toBe("Abatimento de dívida—");
    expect(container.querySelector('[data-spec="TX27"]').textContent).toBe("Empréstimo recebido—");
  });
});

describe("TX25 recolhido não soma altura", () => {
  it("o invólucro de altura zero devolve o gap da coluna (marginBottom negativo)", () => {
    const { container } = render(<TransactionsSummaryCardMobile {...dec} resultado={-1} receita={0} despesa={1} collapsed pageGap={14} />);
    const wrapper = container.querySelector('[data-spec="TX25"]').parentElement;
    expect(wrapper.style.height).toBe("0px");
    expect(wrapper.style.marginBottom).toBe("-14px");
  });
});

describe("TX25: recolhido ao rolar", () => {
  it("linha fixa “Resultado de dez” + valor + ⌄; o toque abre o cartão inteiro", () => {
    const { container } = render(<TransactionsSummaryCardMobile {...dec} resultado={-4603.23} receita={0} despesa={4603.23} debtPaydown={49403.17} collapsed />);
    const bar = container.querySelector('[data-spec="TX25"]');
    expect(bar.textContent).toBe(`Resultado de dez−R$${NB}4.603,23`);
    // o cartão inteiro continua montado (é o sentinela), mas rolado para fora e escondido do leitor de tela
    expect(container.querySelector('[data-spec="TX23"]').getAttribute("aria-hidden")).toBe("true");
  });

  it("com rolagem disponível, o ⌄ rola até o cartão inteiro", () => {
    const scrollIntoView = vi.fn();
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    try {
      render(<TransactionsSummaryCardMobile {...dec} resultado={-1} receita={0} despesa={1} collapsed />);
      fireEvent.click(screen.getByLabelText("Ver o resumo inteiro"));
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
    }
  });

  it("sem rolagem disponível no navegador, o ⌄ cai no controle direto da página", () => {
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = undefined;
    const onChange = vi.fn();
    try {
      render(<TransactionsSummaryCardMobile {...dec} resultado={-1} receita={0} despesa={1} collapsed onCollapsedChange={onChange} />);
      fireEvent.click(screen.getByLabelText("Ver o resumo inteiro"));
      expect(onChange).toHaveBeenCalledWith(false);
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
    }
  });
});

describe("P21", () => {
  it("nenhuma frase negativa em nenhum estado", () => {
    for (const props of [{}, { debtPaydown: 49403.17 }, { received: 20000 }, { collapsed: true }, { unknown: true }]) {
      const { container, unmount } = render(<TransactionsSummaryCardMobile {...dec} resultado={-1} receita={0} despesa={1} {...props} />);
      expect(text(container)).not.toMatch(/não é (gasto|receita)/i);
      unmount();
    }
  });
});
