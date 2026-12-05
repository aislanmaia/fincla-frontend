// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { CardOutflowsChart } from "../CardOutflowsChart.jsx";

// BUG-05: no Extrato a 834–1440 os rótulos das semanas encavalavam ("30/11–05/12 em cu" cortado).
const week = (start, end, rangeLabel, o = {}) => ({ key: start, start, end, rangeLabel, inProgress: false, totalCents: 10000, partCents: null, valueCents: 10000, valueText: "R$ 100,00", ofText: null, heightPct: 100, partPct: 0, chosen: false, faded: false, ...o });
const model = { empty: false, bars: [
  week("2026-11-06", "2026-11-08", "06–08/11"), week("2026-11-09", "2026-11-15", "09–15/11"), week("2026-11-16", "2026-11-22", "16–22/11"),
  week("2026-11-23", "2026-11-29", "23–29/11"), week("2026-11-30", "2026-12-05", "30/11–05/12", { inProgress: true }),
] };
const mount = () => render(<CardOutflowsChart status="ready" model={model} color="#7C3AED" withCategory={false} parcelsText={null} onPickWeek={() => {}} />);
const axisTexts = () => screen.getAllByTestId("week-bar").map((b) => b.lastElementChild.firstChild.textContent);

describe("CardOutflowsChart: rótulos das semanas", () => {
  let before;
  const measure = (width) => { before = globalThis.ResizeObserver; globalThis.ResizeObserver = class { constructor(cb) { this.cb = cb; } observe() { this.cb([{ contentRect: { width } }]); } disconnect() {} }; };
  afterEach(() => { cleanup(); globalThis.ResizeObserver = before; });

  it("com largura de sobra, o intervalo inteiro", () => {
    measure(700);
    mount();
    expect(axisTexts()).toEqual(["06–08/11", "09–15/11", "16–22/11", "23–29/11", "30/11–05/12"]);
  });
  it("coluna estreita: o intervalo vira 'dd/mm' e a semana em curso mantém o dela", () => {
    measure(400); // coluna ≈ 69px; '30/11–05/12' (11 letras) pede 79px
    mount();
    expect(axisTexts()).toEqual(["06/11", "09/11", "16/11", "23/11", "30/11"]);
  });
  it("sem espaço nem para 'dd/mm': rareia e a em curso fica; o valor segue no aria-label", () => {
    measure(200); // coluna ≈ 29px; 'dd/mm' pede 36px
    mount();
    const texts = axisTexts();
    expect(texts[4]).toBe("30/11");
    expect(texts.filter((t) => t.trim() && t !== " ").length).toBeLessThan(5);
    expect(screen.getAllByTestId("week-bar")[1].getAttribute("aria-label")).toBe("Semana 09–15/11: R$ 100,00");
  });
});

describe("CardOutflowsChart: semana em curso", () => {
  afterEach(cleanup);
  it("o texto 'em curso' e o aria-label dizem que a semana está em curso, em qualquer largura", () => {
    const before = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class { constructor(cb) { this.cb = cb; } observe() { this.cb([{ contentRect: { width: 306 } }]); } disconnect() {} }; // coluna ≈ 50px
    mount();
    const last = screen.getAllByTestId("week-bar")[4];
    expect(last.textContent).toContain("em curso");
    expect(last.getAttribute("aria-label")).toBe("Semana 30/11–05/12, em curso: R$ 100,00");
    globalThis.ResizeObserver = before;
  });
});
