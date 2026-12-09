// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { DebtBalanceChart } from "../DebtBalanceChart.jsx";
import { OPACITY, SIZE, T } from "../../../../tokens";

afterEach(cleanup);

const money = (amount) => ({ amount, currency: "BRL" });
const points = [
  { date: "2025-11-10", principal: money("55000.00") },
  { date: "2026-06-10", principal: money("52000.00") },
  { date: "2026-12-10", principal: money("49403.17") },
  { date: "2027-11-10", principal: money("38000.00") },
  { date: "2029-11-10", principal: money("0.00") },
];
const base = { label: "Quanto falta", color: T.blue, points, forecastFrom: "2026-12-10" };

describe("DebtBalanceChart (D11)", () => {
  it("altura SIZE.debtChart.h no computador e hMobile no celular", () => {
    const { container, rerender } = render(<DebtBalanceChart series={[base]} ariaLabel="Gráfico" />);
    expect(container.querySelector("[data-chart-plot]").style.height).toBe(`${SIZE.debtChart.h}px`);
    rerender(<DebtBalanceChart series={[base]} isMobile ariaLabel="Gráfico" />);
    expect(container.querySelector("[data-chart-plot]").style.height).toBe(`${SIZE.debtChart.hMobile}px`);
  });

  it("parte que já passou sólida; previsto com OPACITY.forecast; sem hachura (nenhum <pattern>)", () => {
    const { container } = render(<DebtBalanceChart series={[base]} ariaLabel="Gráfico" />);
    const past = container.querySelector('[data-part="past"]');
    const forecast = container.querySelector('[data-part="forecast"]');
    expect(past.getAttribute("fill")).toBe(T.blue);
    expect(past.getAttribute("fill-opacity")).toBe("1");
    expect(forecast.getAttribute("fill")).toBe(T.blue);
    expect(forecast.getAttribute("fill-opacity")).toBe(String(OPACITY.forecast));
    expect(container.querySelector("pattern")).toBeNull();
  });

  it("eixo Y arredondado para cima: “R$ 60 mil”, “R$ 30 mil”, “R$ 0”", () => {
    render(<DebtBalanceChart series={[base]} ariaLabel="Gráfico" />);
    for (const t of ["R$ 60 mil", "R$ 30 mil", "R$ 0"]) expect(screen.getByText(t)).toBeInTheDocument();
  });

  it("marca de hoje com o rótulo e “hoje” em negrito no eixo X; eixo X em “mmm/aa”", () => {
    render(<DebtBalanceChart series={[base]} today={{ date: "2026-12-10", label: "hoje · R$ 49.403,17" }} ariaLabel="Gráfico" />);
    expect(screen.getByText("hoje · R$ 49.403,17")).toBeInTheDocument();
    const hoje = screen.getByText("hoje", { selector: "[data-axis-x] *" });
    expect(Number(hoje.style.fontWeight)).toBe(700);
    // Prancha DetalheResumo: “hoje” do eixo 11/700 e a marca “hoje · R$ …” 12/600, os dois em minúsculas.
    expect(hoje.style.fontSize).toBe("11px");
    expect(hoje.style.textTransform).not.toBe("uppercase");
    const mark = screen.getByText("hoje · R$ 49.403,17");
    expect([mark.style.fontSize, mark.style.fontWeight]).toEqual(["12px", "600"]);
    expect(mark.style.textTransform).not.toBe("uppercase");
    expect(screen.getByText("nov/25")).toBeInTheDocument();
    expect(screen.getByText("nov/29")).toBeInTheDocument();
  });

  it("legenda: cor · nome · valor de cada série (Simular: Hoje × Com o extra)", () => {
    const extra = { label: "Com o extra", color: T.green, points: points.map((p, i) => ({ ...p, principal: money(String(Math.max(0, 55000 - i * 15000))) })), value: "R$ 48.295,03" };
    render(<DebtBalanceChart series={[{ ...base, label: "Hoje", value: "R$ 49.403,17" }, extra]} ariaLabel="Gráfico" />);
    const items = screen.getAllByTestId("chart-legend-item");
    expect(items.map((i) => i.textContent)).toEqual(["Hoje R$ 49.403,17", "Com o extra R$ 48.295,03"]);
    expect(items[1].querySelector("[data-swatch]").getAttribute("data-color")).toBe(T.green);
    // Prancha: quadradinho da legenda 10 × 10.
    expect(items[1].querySelector("[data-swatch]").style.width).toBe(`${SIZE.swatchMd}px`);
  });

  it("legenda explícita (já passou / previsto pelo contrato): o previsto no tom claro", () => {
    render(<DebtBalanceChart series={[base]} legend={[{ label: "já passou", color: T.blue }, { label: "previsto pelo contrato", color: T.blue, forecast: true }]} ariaLabel="Gráfico" />);
    const items = screen.getAllByTestId("chart-legend-item");
    expect(items.map((i) => i.textContent)).toEqual(["já passou", "previsto pelo contrato"]);
    expect(items[1].querySelector("[data-swatch]").style.opacity).toBe(String(OPACITY.forecast));
  });

  it("acessível: role img com o nome dado", () => {
    render(<DebtBalanceChart series={[base]} ariaLabel="Quanto falta do valor emprestado" />);
    expect(screen.getByRole("img", { name: "Quanto falta do valor emprestado" })).toBeInTheDocument();
  });

  it("série vazia (declarado: balance_series = []) não desenha nada", () => {
    const { container } = render(<DebtBalanceChart series={[{ ...base, points: [] }]} ariaLabel="Gráfico" />);
    expect(container.firstChild).toBeNull();
  });
});
