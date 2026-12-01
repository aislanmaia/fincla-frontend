/** @vitest-environment jsdom */
import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Figure, Figures, MonthBars } from "../AlertDetailBodies.jsx";

afterEach(cleanup);

const headCss = (prefix) => [...document.head.querySelectorAll(`style[data-vg-style^=${prefix}]`)].map((e) => e.textContent).join("\n");

const figs = (v) => (
  <Figures columns={3}>
    <Figure label="Este mês" value={v} testId="a" />
    <Figure label="Média" value="R$ 4.500" testId="b" />
    <Figure label="Diferença" value="+R$ 310" testId="c" />
  </Figures>
);

describe("<Figures> — números grandes do detalhe do aviso", () => {
  it("um tamanho para todos (variável), 20px no máximo, e o valor não parte linha", () => {
    render(figs("R$ 8.810.000"));
    const grid = screen.getByTestId("alert-figures").querySelector(".vg-figures");
    expect(grid.style.getPropertyValue("--vg-figure-clamp")).toMatch(/^clamp\(13px, calc\(\(100cqw - 20px\) \/ 3 \/ [\d.]+\), 20px\)$/);
    expect(screen.getByTestId("a")).toHaveStyle({ whiteSpace: "nowrap" });
    expect(screen.getByTestId("a").style.fontSize).toBe("var(--vg-figure-fit, 20px)");
  });

  it("fallback: 20px fixo antes do clamp, linhas empilhadas sem container query e limite que cresce com o valor", () => {
    const limit = (v) => {
      const { unmount } = render(figs(v));
      const css = headCss("vg-fs-");
      unmount();
      expect(css.indexOf("--vg-figure-fit:20px")).toBeLessThan(css.indexOf("@supports (container-type"));
      expect(css).toMatch(/@supports not \(container-type:inline-size\)\{[^@]*minmax\(0,1fr\)/);
      return Number(/max-width:(\d+)px/.exec(css)[1]);
    };
    expect(limit("R$ 88.810.000,00")).toBeGreaterThan(limit("R$ 810"));
  });
});

describe("<MonthBars> — gráfico Mês a mês", () => {
  const items = [
    { key: "1", label: "ago", value: 4500000, text: "R$ 4.500.000" },
    { key: "2", label: "set", value: 4500000, text: "R$ 4.500.000" },
    { key: "3", label: "out", value: 4500000, text: "R$ 4.500.000" },
    { key: "4", label: "nov", value: 8810000, text: "R$ 8.810.000", current: true },
  ];

  it("a legenda da linha fica fora da área das barras (não cobre valor nenhum)", () => {
    render(<MonthBars items={items} line={{ value: 4500000, text: "média R$ 4.500.000" }} currentColor="#d97706" />);
    const line = screen.getByTestId("alert-month-line");
    expect(line).toHaveTextContent("média R$ 4.500.000");
    expect(line.closest(".vg-bars")).toBeNull();
    expect(line.style.position).not.toBe("absolute");
  });

  it("rótulos nowrap, fixo antes do ajustado e degrau nas barras pares quando não cabe lado a lado", () => {
    render(<MonthBars items={items} line={{ value: 4500000, text: "média R$ 4.500.000" }} currentColor="#d97706" />);
    const css = headCss("vg-bs-");
    expect(css.indexOf(".vg-bar-label{font-size:12px}")).toBeLessThan(css.indexOf("@supports (container-type"));
    expect(css).toMatch(/@container vg-bars \(max-width:\d+px\)\{[^}]*\}\.vg-bs-\d+ \.vg-bar-col:nth-child\(even\)/);
    expect(css).toMatch(/@supports not \(container-type:inline-size\)\{\.vg-bs-\d+ \.vg-bars/);
    expect(screen.getAllByTestId("alert-month-bar")[0].querySelector(".vg-bar-label")).toHaveStyle({ whiteSpace: "nowrap" });
  });
});
