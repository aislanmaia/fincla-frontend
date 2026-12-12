// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

import { CardTransactionsSummary } from "../CardTransactionsSummary.jsx";

afterEach(cleanup);

const ROWS = [
  { name: "Moradia", color: "#6B7280", cents: 120000, valueText: "R$ 1.200,00", state: "default" },
  { name: "Alimentação", color: "#059669", cents: 15000, valueText: "R$ 150,00", state: "default" },
  { name: "Transporte", color: "#2563EB", cents: 15000, valueText: "R$ 150,00", state: "default" },
  { name: "Sem gasto", color: "#D97706", cents: 0, valueText: "R$ 0,00", state: "default" },
];

function mount(rows = ROWS, onToggleCategory = vi.fn()) {
  render(<CardTransactionsSummary status="ready" retry={vi.fn()} header={{ label: "Total movimentado no recorte", value: "R$ 1.500,00", count: 9 }} rows={rows} onToggleCategory={onToggleCategory} />);
  return { section: screen.getByTestId("recorte-summary"), onToggleCategory };
}
const legend = (section, name) => within(section).getByRole("button", { name: `Filtrar por ${name}` });

describe("Resumo do recorte: rosca moderna ligada à legenda", () => {
  it("só categorias com gasto viram fatia; a legenda continua listando todas", () => {
    const { section } = mount();
    expect(section.querySelectorAll('[data-testid^="donut-slice-"]')).toHaveLength(3);
    expect(within(section).getAllByRole("button", { name: /^Filtrar por/ })).toHaveLength(4);
  });

  it("o total fica no miolo e a linha da legenda troca o miolo e destaca a fatia", () => {
    const { section } = mount();
    expect(within(section).getByTestId("donut-center-value").textContent).toBe("R$ 1.500,00");
    fireEvent.mouseEnter(legend(section, "Alimentação"));
    expect(within(section).getByTestId("donut-center-label").textContent).toBe("Alimentação");
    expect(within(section).getByTestId("donut-center-sub").textContent).toBe("10%");
    expect(section.querySelector('[data-testid="donut-slice-Alimentação"]').getAttribute("data-active")).toBe("true");
    fireEvent.mouseLeave(legend(section, "Alimentação"));
    expect(within(section).getByTestId("donut-center-value").textContent).toBe("R$ 1.500,00");
  });

  it("apontar a fatia acende a linha; clicar na fatia filtra como clicar na linha", () => {
    const { section, onToggleCategory } = mount();
    const slice = section.querySelector('[data-testid="donut-slice-Transporte"]');
    fireEvent.mouseEnter(slice);
    expect(legend(section, "Transporte").getAttribute("data-active")).toBe("true");
    expect(legend(section, "Moradia").getAttribute("data-active")).toBe("false");
    fireEvent.click(slice);
    expect(onToggleCategory).toHaveBeenCalledWith(expect.objectContaining({ name: "Transporte" }));
  });

  it("categoria fora do filtro escolhido aparece esmaecida na rosca", () => {
    const { section } = mount(ROWS.map((r) => ({ ...r, state: r.name === "Moradia" ? "chosen" : "faded" })));
    expect(section.querySelector('[data-testid="donut-slice-Moradia"]').getAttribute("opacity")).toBe("1");
    expect(section.querySelector('[data-testid="donut-slice-Transporte"]').getAttribute("opacity")).toBe("0.4");
  });
});
