// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

import { invoiceWire, money } from "../../cards/model/hooks/__tests__/httpDouble.js";
import { toInvoice } from "../../cards/model/invoiceStatus.js";
import { FocusedInvoiceCard } from "../FocusedInvoiceCard.jsx";
import { T } from "../../../tokens";
import { OTHERS_COLOR, OTHERS_KEY, groupTopWithOthers } from "../CompositionDonut.jsx";
import { principal } from "./homeMass.js";

afterEach(cleanup);
const TODAY = "2026-11-27";

const cat = (id, name, total, pct, color) => ({ category_id: id, category_name: name, total: money(total), percentage: pct, category_color: color });
const FIVE = [
  cat("a", "Alimentação", 500, 50, "#111111"),
  cat("b", "Transporte", 200, 20, "#222222"),
  cat("c", "Lazer", 150, 15, "#333333"),
  cat("d", "Saúde", 100, 10, "#444444"),
  cat("e", "Educação", 50, 5, "#555555"),
];

function mount(breakdown) {
  const wire = { ...invoiceWire({ month: "2026-11", status: "open", closing_date: "2026-11-30", due_date: "2026-12-07", total_amount: money(1000) }), category_breakdown: breakdown };
  const view = { invoice: toInvoice(wire, "BRL", { today: TODAY }), raw: wire, lastReconciliation: null };
  render(<FocusedInvoiceCard state="ready" card={principal} view={view} today={TODAY} canReconcile onAnalysis={vi.fn()} />);
  return screen.getByLabelText("Fatura do cartão em foco");
}

describe("groupTopWithOthers", () => {
  const list = (n) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, name: `Cat ${i}`, totalCents: (n - i) * 100, percent: null, color: "#000" }));
  it("até 4 categorias: cada uma é uma fatia, sem 'Outras'", () => {
    expect(groupTopWithOthers(list(4)).groups.map((g) => g.name)).toEqual(["Cat 0", "Cat 1", "Cat 2", "Cat 3"]);
  });
  it("5 ou mais: top 3 + 'Outras' somando o resto, com os membros", () => {
    const { groups, sum } = groupTopWithOthers(list(6));
    expect(groups.map((g) => g.name)).toEqual(["Cat 0", "Cat 1", "Cat 2", "Outras"]);
    expect(groups[3].totalCents).toBe(300 + 200 + 100);
    expect(groups[3].members.map((m) => m.name)).toEqual(["Cat 3", "Cat 4", "Cat 5"]);
    expect(groups.reduce((a, g) => a + g.totalCents, 0)).toBe(sum);
  });
  it("categoria sem valor não vira fatia; nada a somar devolve vazio", () => {
    expect(groupTopWithOthers([{ id: "x", name: "X", totalCents: null }]).groups).toEqual([]);
  });
});

describe("rosca da fatura em foco: fatias = linhas da legenda", () => {
  it("mostra top 3 + Outras: 4 fatias e 4 linhas, na mesma ordem", () => {
    const block = mount(FIVE);
    const rows = within(block).getAllByTestId("composition-row");
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining("Alimentação"), expect.stringContaining("Transporte"), expect.stringContaining("Lazer"), expect.stringContaining("Outras"),
    ]);
    expect(block.querySelectorAll('[data-testid^="donut-slice-"]')).toHaveLength(4);
    expect(block.querySelector(`[data-testid="donut-slice-${OTHERS_KEY}"]`)).toBeTruthy();
  });

  it("apontar a linha destaca a fatia e troca o miolo; sair volta ao total", () => {
    const block = mount(FIVE);
    const [alim] = within(block).getAllByTestId("composition-row");
    fireEvent.mouseEnter(alim);
    expect(block.querySelector('[data-testid="donut-slice-cat-a"]').getAttribute("data-active")).toBe("true");
    expect(within(block).getByTestId("donut-center-label").textContent).toBe("Alimentação");
    expect(within(block).getByTestId("donut-center-sub").textContent).toBe("50%");
    fireEvent.mouseLeave(alim);
    expect(within(block).getByTestId("donut-center-label").textContent).toBe("Total");
  });

  it("apontar a fatia destaca a linha", () => {
    const block = mount(FIVE);
    fireEvent.mouseEnter(block.querySelector('[data-testid="donut-slice-cat-b"]'));
    const rows = within(block).getAllByTestId("composition-row");
    expect(rows[1].getAttribute("data-active")).toBe("true");
    expect(rows[0].getAttribute("data-active")).toBe("false");
  });

  it("'Outras' abre e fecha a lista das categorias que a compõem; clicar na fatia faz o mesmo", () => {
    const block = mount(FIVE);
    expect(within(block).queryAllByTestId("composition-member")).toHaveLength(0);
    const others = within(block).getAllByTestId("composition-row")[3];
    fireEvent.click(others);
    expect(within(block).getAllByTestId("composition-member").map((m) => m.textContent)).toEqual([
      expect.stringContaining("Saúde"), expect.stringContaining("Educação"),
    ]);
    fireEvent.click(block.querySelector(`[data-testid="donut-slice-${OTHERS_KEY}"]`));
    expect(within(block).queryAllByTestId("composition-member")).toHaveLength(0);
  });

  it("com 4 categorias ou menos não há 'Outras'", () => {
    const block = mount(FIVE.slice(0, 4));
    expect(within(block).getAllByTestId("composition-row")).toHaveLength(4);
    expect(block.textContent).not.toContain("Outras");
  });

  it("'Outras' nunca tem a cor de uma categoria: Moradia usa o cinza neutro do sistema e as duas fatias seguem distintas", () => {
    expect(OTHERS_COLOR.toUpperCase()).not.toBe(T.categoryNeutral.toUpperCase());
    const block = mount([cat("h", "Moradia", 700, 70, T.categoryNeutral), ...FIVE.slice(1)]);
    const stroke = (key) => block.querySelector(`[data-testid="donut-slice-${key}"]`).getAttribute("stroke").toUpperCase();
    expect(stroke("cat-h")).toBe(T.categoryNeutral.toUpperCase());
    expect(stroke(OTHERS_KEY)).not.toBe(stroke("cat-h"));
  });
});
