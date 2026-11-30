/** @vitest-environment jsdom */
import React from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { AlertsBlock } from "../AlertsCard.jsx";
import { DEFAULT_SHAPE, writeShape } from "../dashboardShape.js";

/**
 * Formato padrão (1ª visita, nada guardado) do esqueleto dos avisos no CELULAR. Medido no celular (390 px, conta
 * com 4 linhas): linhas de 53 px (2 linhas de texto) ou 37 px (1 linha), a ação do estado 64 px, o rodapé 34 px.
 * O padrão tem de reservar quase tudo isso, senão o bloco chega ~150 px maior e empurra a tela.
 */
const vm = (over = {}) => ({
  isMobile: true, organizationId: "o-skel-m", shapeOrgId: "o-skel-m", signals: { alertsResponse: null },
  sections: { alerts: "loading", overview: "loading" }, statement: null, ...over,
});
const rows = () => document.querySelectorAll("[data-testid='alerts-skeleton'] li").length;
const action = () => screen.queryByTestId("overview-mobile-action-skeleton");
const twoLine = (li) => (li.textContent ?? "").length > 40;

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("esqueleto dos avisos no celular: formato padrão", () => {
  it("o padrão do celular são 4 linhas (a conta comum tem 3 a 4), e é um valor próprio do formato", () => {
    expect(DEFAULT_SHAPE.alertLinesMobile).toBe(4);
  });

  it("1ª visita: 4 linhas (as três primeiras de duas linhas de texto), a ação reservada e o rodapé", () => {
    render(<AlertsBlock vm={vm()} />);
    expect(rows()).toBe(4);
    const lis = [...document.querySelectorAll("[data-testid='alerts-skeleton'] li")];
    expect(lis.map(twoLine)).toEqual([true, true, true, false]);
    expect(action()).toBeTruthy();
  });

  it("com a leitura do resumo pronta e SEM ação no estado, a ação não é reservada; com ação, continua reservada", () => {
    const { unmount } = render(<AlertsBlock vm={vm({ sections: { alerts: "loading", overview: "ready" }, statement: { action: null } })} />);
    expect(action()).toBeNull();
    unmount();
    render(<AlertsBlock vm={vm({ sections: { alerts: "loading", overview: "ready" }, statement: { action: { label: "Registrar receita" } } })} />);
    expect(action()).toBeTruthy(); // não some quando o resumo chega antes dos avisos
  });

  it("formato guardado do celular vale sobre o padrão; o do computador não o muda", () => {
    writeShape("o-skel-m", { alertLinesMobile: 2, alertLines: 5 });
    render(<AlertsBlock vm={vm()} />);
    expect(rows()).toBe(2);
  });
});
