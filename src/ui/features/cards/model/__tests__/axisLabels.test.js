import { describe, expect, it } from "vitest";

import { fitAxisLabels, paceAxisLabels, textWidth } from "../axisLabels.js";

const F = 12;
const W = (n) => textWidth("x".repeat(n), F);

describe("fitAxisLabels (BUG-05): rótulo de eixo nunca passa da própria coluna", () => {
  const weeks = [
    { full: "06–08/11", short: "06/11" }, { full: "09–15/11", short: "09/11" }, { full: "16–22/11", short: "16/11" },
    { full: "23–29/11", short: "23/11" }, { full: "30/11–05/12 em curso", short: "30/11", keep: true },
  ];
  it("não medido (sem largura) ou com folga: tudo inteiro", () => {
    expect(fitAxisLabels(weeks, null, F)).toEqual(weeks.map((w) => w.full));
    expect(fitAxisLabels(weeks, 400, F)).toEqual(weeks.map((w) => w.full));
  });
  it("a coluna não comporta o longo mas comporta o curto: todos viram a forma curta", () => {
    expect(fitAxisLabels(weeks, W(6), F)).toEqual(["06/11", "09/11", "16/11", "23/11", "30/11"]);
  });
  it("nem o curto cabe: rareia de k em k, sem nunca mostrar dois vizinhos, e a 'keep' fica", () => {
    const out = fitAxisLabels(weeks, W(3), F); // curto = 5 letras → k = 2
    expect(out).toEqual(["06/11", null, "16/11", null, "30/11"]);
    const shown = out.map((t, i) => (t ? i : null)).filter((i) => i != null);
    shown.slice(1).forEach((i, n) => expect(i - shown[n]).toBeGreaterThanOrEqual(2));
    expect(out[4]).toBe("30/11");
  });
  it("cada texto mostrado cabe na faixa que ocupa (k colunas)", () => {
    for (const slot of [W(2), W(3), W(4), W(5), W(7), W(12)]) {
      const out = fitAxisLabels(weeks, slot, F);
      const widest = Math.max(...out.filter(Boolean).map((t) => textWidth(t, F)));
      const shown = out.map((t, i) => (t ? i : null)).filter((i) => i != null);
      const minGap = shown.length > 1 ? Math.min(...shown.slice(1).map((i, n) => i - shown[n])) : Infinity;
      expect(widest).toBeLessThanOrEqual(slot * Math.min(minGap, weeks.length) + 0.001);
    }
  });
});

describe("fitAxisLabels: a semana em curso tem prioridade absoluta", () => {
  const week = (full, short, extra = {}) => ({ full, short, ...extra });
  const probe = [week("26/10–01/11", "31/10"), week("02–08/11", "02/11"), week("09–15/11", "09/11"), week("16–22/11", "21/11", { keep: true }), week("23–29/11 em curso", "em curso", { keep: true, top: true })];
  it.each([40, 50])("coluna de %i px, 4ª escolhida e 5ª em curso: 'em curso' fica; a escolhida cede", (slot) => {
    const out = fitAxisLabels(probe, slot, 12);
    expect(out[4]).toBe("em curso");
    expect(out[3]).toBeNull();
  });
  it("sem a em curso, a escolhida continua tendo prioridade sobre o resto", () => {
    const out = fitAxisLabels(probe.map((p) => ({ ...p, top: false, keep: p.keep && p.short === "21/11" })), 40, 12);
    expect(out[3]).toBe("21/11");
  });
});

describe("paceAxisLabels (BUG-05): 'hoje' vs a data do fim do ciclo", () => {
  const base = { startX: 8, endX: 556, startText: "06/11", endText: "05/12", fontSize: F };
  // 30 dias: 548/29 ≈ 18,9 por dia
  const at = (day) => 8 + ((day - 1) / 29) * 548;
  it("hoje no meio do ciclo: frase inteira, centrada, e a data do fim aparece", () => {
    expect(paceAxisLabels({ ...base, todayX: at(15), todayText: "hoje · 20/11" })).toEqual({ today: { text: "hoje · 20/11", anchor: "middle" }, end: true });
  });
  it("hoje a 2 dias do fim (03/12): a frase acaba no ponto e não toca a data do fim", () => {
    const r = paceAxisLabels({ ...base, todayX: at(28), todayText: "hoje · 03/12" });
    expect(r.end).toBe(true);
    expect(r.today).toEqual({ text: "hoje · 03/12", anchor: "end" });
    const right = at(28);
    expect(right).toBeLessThan(556 - textWidth("05/12", F));
  });
  it("hoje colado no fim: a data do fim sai e fica o 'hoje' (mesma data)", () => {
    const r = paceAxisLabels({ ...base, todayX: 556, todayText: "hoje · 05/12" });
    expect(r.end).toBe(false);
    expect(r.today.text).toContain("hoje");
  });
  it("fatura fechada (sem hoje): só início e fim", () => {
    expect(paceAxisLabels({ ...base, todayX: null, todayText: null })).toEqual({ today: null, end: true });
  });
});
