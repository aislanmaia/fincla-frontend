/** @vitest-environment jsdom */
import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PeriodStats, moneyWidthEm } from "../MainCard.jsx";

/* jsdom não calcula layout, então o teste prende o ESTILO que impede a quebra (BUG-02):
   o valor de dinheiro nunca parte linha, e a grade do celular se ajusta ao conteúdo. */
const fmt = (n) => `R$ ${Math.abs(n).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
const vm = (over = {}) => ({
  isMobile: false,
  fmtAbs: fmt,
  fmtSgn: (n) => `${n < 0 ? "−" : "+"}${fmt(n)}`,
  inc: 0,
  exp: 2980,
  balance: -2980,
  totalsKnown: true,
  periodHasToday: true,
  periodInOneMonth: true,
  statementMonth: "novembro",
  kpiPeriodPhrase: "Novembro",
  isPeriodWithoutActivity: false,
  ...over,
});

afterEach(cleanup);

/** O CSS do ajuste vai para o <head> (nada de <style> dentro do card). */
const headCss = () => [...document.head.querySelectorAll("style[data-vg-style^=vg-ss-]")].map((e) => e.textContent).join("\n");

describe("<PeriodStats> — valor em dinheiro não quebra linha", () => {
  it.each([false, true])("Entrou/Saiu/Resultado com nowrap (isMobile=%s)", (isMobile) => {
    render(<PeriodStats vm={vm({ isMobile })} />);
    expect(screen.getByTestId("overview-entrou")).toHaveStyle({ whiteSpace: "nowrap" });
    expect(screen.getByTestId("overview-saiu")).toHaveStyle({ whiteSpace: "nowrap" });
    const resultado = screen.getByTestId("overview-resultado");
    expect(resultado).toHaveStyle({ whiteSpace: "nowrap" });
    expect(resultado.textContent).toBe("−R$ 2.980,00");
  });

  it("celular: três colunas minmax(0,1fr) com vão de 12px e um só tamanho de fonte (variável) para os três valores", () => {
    render(<PeriodStats vm={vm({ isMobile: true })} />);
    const grid = screen.getByTestId("dashboard-headline-resultado");
    expect(grid.style.gridTemplateColumns).toBe("repeat(3, minmax(0, 1fr))");
    expect(grid.style.gap).toBe("12px");
    const fit = grid.style.getPropertyValue("--vg-stat-fit");
    expect(fit).toMatch(/^clamp\(13px, calc\(\(100cqw - 24px\) \/ 3 \/ [\d.]+\), 16px\)$/);
    for (const id of ["overview-entrou", "overview-saiu", "overview-resultado"]) {
      expect(screen.getByTestId(id).className).toBe("vg-stat-value");
      expect(screen.getByTestId(id).style.fontSize).toBe("");
    }
  });

  it("celular: o contêiner de consulta e a regra de linhas empilhadas existem, com o limite crescendo com o maior valor", () => {
    const limit = (v) => {
      const { container, unmount } = render(<PeriodStats vm={vm({ isMobile: true, inc: v, exp: 0, balance: v })} />);
      const css = headCss();
      const n = Number(/max-width:(\d+)px/.exec(css)[1]);
      expect(container.querySelector("[data-testid=dashboard-headline-fit]").style.containerType).toBe("inline-size");
      expect(css).toContain("grid-template-columns:minmax(0,1fr)");
      unmount();
      return n;
    };
    expect(limit(123456789.01)).toBeGreaterThan(limit(1234.5));
  });

  it("celular sem container queries: tamanho fixo antes do ajustado e linhas empilhadas em @supports not", () => {
    const { container } = render(<PeriodStats vm={vm({ isMobile: true })} />);
    const css = headCss();
    expect(css.indexOf(".vg-stat-value{font-size:16px}")).toBeGreaterThanOrEqual(0);
    expect(css.indexOf(".vg-stat-value{font-size:16px}")).toBeLessThan(css.indexOf("@supports (container-type:inline-size)"));
    expect(css).toMatch(/@supports not \(container-type:inline-size\)\{[^@]*grid-template-columns:minmax\(0,1fr\)/);
  });

  it("celular com duas moedas: sempre em linhas (limite alto) e as moedas não partem linha", () => {
    const split = [{ currency: "BRL", income: 4800, expenses: 100, result: 4700 }, { currency: "USD", income: 800, expenses: 20, result: 780 }];
    const { container } = render(<PeriodStats vm={vm({ isMobile: true, totalsKnown: false, periodMoney: { split } })} />);
    expect(Number(/max-width:(\d+)px/.exec(headCss())[1])).toBeGreaterThan(10000);
    expect(screen.getByTestId("dashboard-headline-resultado").style.gridTemplateColumns).toBe("minmax(0, 1fr)");
  });

  it("computador: máximo de 22px (o de sempre), três colunas, vão de 12px e a mesma regra de ajuste e de linhas", () => {
    const { container } = render(<PeriodStats vm={vm()} />);
    const grid = screen.getByTestId("dashboard-headline-resultado");
    expect(grid.style.gridTemplateColumns).toBe("repeat(3, minmax(0, 1fr))");
    expect(grid.style.gap).toBe("12px");
    expect(grid.style.getPropertyValue("--vg-stat-fit")).toMatch(/^clamp\(13px, calc\(\(100cqw - 24px\) \/ 3 \/ [\d.]+\), 22px\)$/);
    const css = headCss();
    expect(css).toContain(".vg-stat-value{font-size:22px}");
    expect(css).toMatch(/@supports not \(container-type:inline-size\)\{[^@]*grid-template-columns:minmax\(0,1fr\)/);
    expect(css).toMatch(/@container vg-stats \(max-width:\d+px\)/);
  });

  it("computador com duas moedas: três colunas como na main (17px, vão de 12px), sem forçar linhas", () => {
    const split = [{ currency: "BRL", income: 4800, expenses: 100, result: 4700 }, { currency: "USD", income: 800, expenses: 20, result: 780 }];
    render(<PeriodStats vm={vm({ totalsKnown: false, periodMoney: { split } })} />);
    const grid = screen.getByTestId("dashboard-headline-resultado");
    expect(grid.style.gridTemplateColumns).toBe("repeat(3, minmax(0, 1fr))");
    expect(grid.style.gap).toBe("12px");
    expect(grid.style.getPropertyValue("--vg-stat-fit")).toMatch(/, 17px\)$/);
    expect(Number(/max-width:(\d+)px/.exec(headCss())[1])).toBeLessThan(10000);
    expect(screen.getByTestId("overview-entrou")).toHaveStyle({ whiteSpace: "normal" });
  });
});

describe("moneyWidthEm", () => {
  it("cresce com os dígitos e cobre a largura medida (R$ 32.500.000,00 = 8,48 em)", () => {
    expect(moneyWidthEm("R$ 32.500.000,00")).toBeGreaterThanOrEqual(8.48);
    expect(moneyWidthEm("R$ 1.000.000,00")).toBeGreaterThan(moneyWidthEm("R$ 1.000,00"));
    expect(moneyWidthEm("−R$ 12.345.678,90")).toBeGreaterThanOrEqual(9.02);
  });
});
