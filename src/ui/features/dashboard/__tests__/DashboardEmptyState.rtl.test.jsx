/** @vitest-environment jsdom */

import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { DashboardEmptyState } from "../DashboardEmptyState.jsx";
import { baseMoneyFormatters } from "../../../money/useBaseCurrencyMoney.js";

afterEach(cleanup);

/**
 * A Visão Geral antes da primeira transação, na moeda base da organização (#310).
 *
 * É teste da SEÇÃO, não da página: com a API real (MSW) o hook nunca entrega "organização
 * ativa, sem erro e sem resumo" — esse estado só existe para quem ainda não tem organização.
 * Por isso a seção é montada direto, com o modelo mínimo que ela lê.
 */
function renderEmpty(currency, extraRecs) {
  const vm = {
    money: baseMoneyFormatters(currency),
    periodBadge: "01/04 – 30/04",
    isMobile: false,
    onNav: vi.fn(),
    onNewTx: vi.fn(),
    extraRecs,
    onboardingData: null,
  };
  const view = render(<DashboardEmptyState vm={vm} />);
  // O app tem duas convenções de espaço em dinheiro (U+00A0 do Intl e o espaço comum): aqui só importa a unidade.
  return { text: view.container.textContent.replace(/\u00a0/g, " ") };
}

describe("DashboardEmptyState — valores na moeda base", () => {
  const rec = [{ desc: "Salário", dia: 5, val: 3000, valorTipo: "fixo" }];

  it("com a base em dólar: a receita registrada e o zero saem em US$, nada em R$", () => {
    const { text } = renderEmpty("USD", rec);
    expect(text).toContain("US$ 3.000,00");
    expect(text).toContain("US$ 0");
    expect(text).not.toMatch(/R\$/);
  });

  it("sem moeda conhecida: travessão, nunca R$", () => {
    const { text } = renderEmpty(null, rec);
    expect(text).not.toMatch(/R\$/);
    expect(text).toContain("—");
  });

  it("sem receita registrada: convida a registrar a primeira transação", () => {
    const { text } = renderEmpty("BRL", []);
    expect(text).toContain("O dashboard nasce aqui");
  });
});
