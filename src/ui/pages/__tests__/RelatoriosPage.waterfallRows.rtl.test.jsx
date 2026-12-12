/** @vitest-environment jsdom */

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";

import { WaterfallRows } from "../RelatoriosPage.jsx";

afterEach(cleanup);
const fmtK = (v) => String(Math.abs(Number(v)));

describe("WaterfallRows (cascata no celular)", () => {
  it("mostra o nome inteiro de cada item (sem reticências forçadas) e o valor com sinal", () => {
    const rows = [
      { nome: "Receita", val: 5000, tipo: "receita" },
      { nome: "Lazer e entretenimento", val: -388, tipo: "despesa" },
      { nome: "Saldo", val: 4612, tipo: "saldo" },
    ];
    render(<WaterfallRows rows={rows} fmtK={fmtK} />);
    const lines = screen.getAllByTestId("waterfall-row");
    expect(lines).toHaveLength(3);
    expect(within(lines[1]).getByText("Lazer e entretenimento")).toBeTruthy();
    expect(within(lines[0]).getByText("+5000")).toBeTruthy();
    expect(within(lines[1]).getByText("-388")).toBeTruthy();
    expect(within(lines[2]).getByText("4612")).toBeTruthy();
  });

  it("gasto maior que a receita: saldo negativo aparece com sinal e a barra continua dentro da trilha", () => {
    const rows = [
      { nome: "Receita", val: 100, tipo: "receita" },
      { nome: "Moradia", val: -1200, tipo: "despesa" },
      { nome: "Saldo", val: -1100, tipo: "saldo" },
    ];
    render(<WaterfallRows rows={rows} fmtK={fmtK} />);
    const lines = screen.getAllByTestId("waterfall-row");
    expect(within(lines[2]).getByText("-1100")).toBeTruthy();
    for (const line of lines) {
      const bar = line.querySelectorAll("div")[0].lastElementChild;
      const left = parseFloat(bar.style.left);
      const width = parseFloat(bar.style.width);
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left + width).toBeLessThanOrEqual(100.01);
    }
  });

  it("sem linhas: mensagem de vazio", () => {
    render(<WaterfallRows rows={[]} fmtK={fmtK} />);
    expect(screen.getByText(/Sem dados de cascata/)).toBeTruthy();
  });
});
