// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { BarChartCard } from "../BarChartCard.jsx";

afterEach(cleanup);
const bars = [
  { key: "a", label: "set", valueText: "R$ 50", heightPct: 50, color: "#7C3AED", selected: false, ariaLabel: "a" },
  { key: "b", label: "out", valueText: "R$ 100", heightPct: 100, color: "#7C3AED", selected: true, ariaLabel: "b" },
  { key: "c", label: "nov", valueText: "R$ 0", heightPct: 0, color: "#7C3AED", selected: false, ariaLabel: "c" },
];

describe("<BarChartCard>: 56/34 é largura máxima; a altura é proporcional à área", () => {
  it("computador: maxWidth 56, a maior barra a 100% da região, a metade a 50%, zero sem altura", () => {
    render(<BarChartCard bars={bars} area={190} onPick={() => {}} />);
    const fills = screen.getAllByTestId("chart-bar-fill");
    expect(fills.map((f) => f.style.maxWidth)).toEqual(["56px", "56px", "56px"]);
    expect(fills.map((f) => f.style.height)).toEqual(["50%", "100%", "0%"]);
    expect(fills[2].style.minHeight).toBe("0px");
    expect(screen.getByRole("group").style.height).toBe("190px");
  });

  it("celular (folha): maxWidth 34, área 120, gap 6", () => {
    render(<BarChartCard bars={bars} area={190} compact onPick={() => {}} />);
    expect(screen.getAllByTestId("chart-bar-fill").every((f) => f.style.maxWidth === "34px")).toBe(true);
    expect(screen.getByRole("group").style.height).toBe("120px");
    expect(screen.getByRole("group").style.gap).toBe("6px");
  });

  it("folha: rótulo do eixo só o mês (sem o estado), valor sem quebra de linha e alinhado às bordas nas pontas", () => {
    const withState = bars.map((b, i) => ({ ...b, label: ["set · paga", "out · aberta", "nov · prevista"][i] }));
    render(<BarChartCard bars={withState} area={190} compact onPick={() => {}} />);
    const buttons = screen.getAllByTestId("chart-bar");
    expect(buttons.map((b) => b.lastChild.textContent)).toEqual(["set", "out", "nov"]);
    const values = buttons.map((b) => b.firstChild);
    expect(values.every((v) => v.style.whiteSpace === "nowrap")).toBe(true);
    expect(values.map((v) => v.style.alignSelf)).toEqual(["flex-start", "center", "flex-end"]);
  });

  it("computador: o rótulo mantém o estado e o valor também não quebra", () => {
    render(<BarChartCard bars={bars.map((b) => ({ ...b, label: "nov · aberta" }))} area={190} onPick={() => {}} />);
    expect(screen.getAllByTestId("chart-bar")[0].lastChild.textContent).toBe("nov · aberta");
    expect(screen.getAllByTestId("chart-bar")[0].firstChild.style.whiteSpace).toBe("nowrap");
  });

  it("a linha do rótulo do eixo tem a mesma altura em todas as barras (a escolhida não fica mais alta)", () => {
    for (const compact of [false, true]) {
      cleanup();
      render(<BarChartCard bars={bars} area={190} compact={compact} onPick={() => {}} />);
      const labels = screen.getAllByTestId("chart-bar").map((b) => b.lastChild);
      expect(new Set(labels.map((l) => l.style.height)).size).toBe(1);
      expect(labels[0].style.height).toBe("18px");
      expect(new Set(labels.map((l) => l.style.lineHeight)).size).toBe(1);
    }
  });
});

describe("<BarChartCard>: rótulos do eixo sem sobreposição (BUG-05)", () => {
  let restore;
  const measure = (width) => {
    const before = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class { constructor(cb) { this.cb = cb; } observe() { this.cb([{ contentRect: { width } }]); } disconnect() {} };
    restore = () => { globalThis.ResizeObserver = before; };
  };
  afterEach(() => restore?.());
  const labelsOf = () => screen.getAllByTestId("chart-bar").map((b) => b.lastElementChild.textContent);
  const evo = ["jun", "jul", "ago", "set", "out · paga", "nov · aberta", "dez · prevista"].map((label, i) => ({ key: String(i), label, valueText: "R$ 1,00", heightPct: 50, color: "#7C3AED", selected: i === 5, ariaLabel: label }));
  const weeks = [["06–08/11", "06/11"], ["09–15/11", "09/11"], ["16–22/11", "16/11"], ["23–29/11", "23/11"], ["30/11–05/12 em curso", "em curso"]].map(([label, shortLabel], i) => ({ key: String(i), label, shortLabel, valueText: "R$ 1,00", heightPct: 50, color: "#7C3AED", selected: false, inProgress: i === 4, ariaLabel: label }));

  it("sem medida (jsdom): rótulos inteiros, como antes", () => {
    render(<BarChartCard bars={evo} area={190} onPick={() => {}} />);
    expect(labelsOf()).toEqual(["jun", "jul", "ago", "set", "out · paga", "nov · aberta", "dez · prevista"]);
  });
  it("Evolução a 1024 (gráfico de ~330px): a coluna de 38px não comporta 'dez · prevista', vira o mês", () => {
    measure(330);
    render(<BarChartCard bars={evo} area={190} onPick={() => {}} />);
    expect(labelsOf()).toEqual(["jun", "jul", "ago", "set", "out", "nov", "dez"]);
  });
  it("Semanas com folga para o curto (~330px): datas 'dd/mm' e a semana em curso diz 'em curso'", () => {
    measure(330);
    render(<BarChartCard bars={weeks} area={170} onPick={() => {}} />);
    expect(labelsOf()).toEqual(["06/11", "09/11", "16/11", "23/11", "em curso"]);
  });
  it("coluna de ~50px (gráfico de ~290px): rareia as datas, mas 'em curso' NUNCA some", () => {
    measure(290);
    render(<BarChartCard bars={weeks} area={170} onPick={() => {}} />);
    const out = labelsOf();
    expect(out[4]).toBe("em curso");
    expect(out[3]).toBe(""); // o vizinho cede o lugar
  });
  it("sem espaço nem para 'dd/mm': rareia e a semana em curso fica", () => {
    measure(150);
    render(<BarChartCard bars={weeks} area={170} onPick={() => {}} />);
    const out = labelsOf();
    expect(out[4]).toBe("em curso");
    expect(out.filter(Boolean).length).toBeLessThan(5);
  });
});
