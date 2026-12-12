/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { BudgetFillCard } from "../BudgetFillCard.jsx";
import { ModernDonut } from "../ModernDonut.jsx";

afterEach(cleanup);

describe("BudgetFillCard", () => {
  it("estouro de orçamento mostra o percentual real no selo (150%), não 100%", () => {
    render(<BudgetFillCard name="Mercado" spentLabel="R$ 750" goalLabel="R$ 500" percent={150} />);
    expect(screen.getByText("150%")).toBeTruthy();
  });
  it("o preenchimento nunca passa de 100% da largura", () => {
    const { container } = render(<BudgetFillCard name="Mercado" spentLabel="R$ 750" goalLabel="R$ 500" percent={150} />);
    expect(container.querySelector('[aria-hidden="true"]').style.width).toBe("100%");
  });
});

describe("ModernDonut", () => {
  it("fatia de valor zero não vira fatia e não tira o anel inteiro de uma categoria só", () => {
    const arcs = [
      { key: "a", color: "#2563EB", fraction: 1, offset: 0 },
      { key: "zero", color: "#7C3AED", fraction: 0, offset: 1 },
    ];
    render(<ModernDonut arcs={arcs} size={140} defaultValue="R$ 10,00" />);
    expect(screen.getAllByTestId(/^donut-slice-/)).toHaveLength(1);
    const slice = screen.getByTestId("donut-slice-a");
    const [dash] = slice.getAttribute("stroke-dasharray").split(" ");
    const circ = Number(slice.getAttribute("stroke-dasharray").split(" ")[1]);
    expect(Number(dash)).toBeCloseTo(circ, 0);
  });
});
