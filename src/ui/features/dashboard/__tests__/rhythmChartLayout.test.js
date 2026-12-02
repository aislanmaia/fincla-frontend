import { describe, expect, it } from "vitest";
import { ARROW_HALF, DOT_R, HARD_MAX_STEM, MAX_STEM, planRhythmChart, planXTicks, rectHitsPolyline, separateFromMidpoint, stemLength } from "../rhythmChartLayout.js";

/**
 * Os 7 cenários da prancha `final/ritmo-de-gastos` (previsto = R$ 4.800 no mês, 30 dias).
 * Cada um vira uma série de gasto acumulado que termina no valor da prancha.
 */
const DIM = 30;
const expectedAt = (d) => Math.round((4800 * d) / DIM);
const wiggle = (d) => Math.sin(d * 1.7) * 35;

const SCENARIOS = {
  "1 · bem abaixo (dia 27)": { day: 27, spent: 512, shape: (d) => (d <= 2 ? 300 + (d - 1) * 180 : 480 + ((d - 2) * 32) / 25) },
  "2 · colado no previsto (dia 18)": { day: 18, spent: 2790, shape: (d) => (2790 * d) / 18 + (d === 18 ? 0 : wiggle(d)) },
  "3 · levemente acima (dia 20)": { day: 20, spent: 3400, shape: (d) => (3400 * d) / 20 + 120 * Math.sin((Math.PI * d) / 20) },
  "4 · bem acima (dia 15)": { day: 15, spent: 3600, shape: (d) => 3600 * Math.sqrt(d / 15) },
  "5 · cruzou no meio do mês (dia 22)": { day: 22, spent: 3900, shape: (d) => 3900 * (d / 22) ** 1.6 },
  "6 · início do mês (dia 3)": { day: 3, spent: 180, shape: (d) => 60 * d },
  "7 · mês encerrado (dia 30)": { day: 30, spent: 4187, shape: (d) => 4187 * (d / 30) ** 0.95 },
};

function scenarioInput(s, width = 680) {
  const spentSeries = Array.from({ length: DIM }, (_, i) => (i + 1 <= s.day ? Math.round(s.shape(i + 1)) : null));
  spentSeries[s.day - 1] = s.spent;
  return {
    width,
    height: 210,
    day: s.day,
    spentSeries,
    expectedSeries: Array.from({ length: DIM }, (_, i) => expectedAt(i + 1)),
    spentText: `Gasto R$ ${s.spent.toLocaleString("pt-BR")}`,
    expectedText: `Previsto R$ ${expectedAt(s.day).toLocaleString("pt-BR")}`,
  };
}

const overlap = (a, b, pad = 2) =>
  a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
const center = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** A pílula do balão (retângulo com pontas redondas de raio h/2) contém o ponto? */
function pillContains(box, p) {
  const r = box.h / 2;
  if (p.y < box.y || p.y > box.y + box.h) return false;
  const cx = Math.min(Math.max(p.x, box.x + r), box.x + box.w - r);
  return Math.hypot(p.x - cx, p.y - (box.y + r)) <= r + 1e-9;
}
/** Os dois cantos da base da seta: ficam dentro do balão (senão aparece fresta entre haste e balão). */
function arrowBaseCorners(arrow) {
  const { root } = arrow;
  return arrow.side === "left" || arrow.side === "right"
    ? [{ x: root.x, y: root.y - ARROW_HALF }, { x: root.x, y: root.y + ARROW_HALF }]
    : [{ x: root.x - ARROW_HALF, y: root.y }, { x: root.x + ARROW_HALF, y: root.y }];
}
const arrowJoined = (lab) => arrowBaseCorners(lab.arrow).every((c) => pillContains(lab.box, c));

describe("planRhythmChart — rótulos do gráfico de ritmo (prancha final/ritmo-de-gastos)", () => {
  describe.each(Object.entries(SCENARIOS))("cenário %s", (_name, s) => {
    const plan = planRhythmChart(scenarioInput(s));

    it("os dois rótulos ficam separados entre si", () => {
      expect(overlap(plan.spent.box, plan.expected.box)).toBe(false);
    });
    it("nenhum rótulo cobre o traçado do gasto, o do previsto nem sai do gráfico", () => {
      for (const lab of [plan.spent, plan.expected]) {
        expect(rectHitsPolyline(lab.box, plan.lines.spent, 1.5)).toBe(false);
        expect(rectHitsPolyline(lab.box, plan.lines.expected, 1.5)).toBe(false);
        expect(lab.box.x).toBeGreaterThanOrEqual(plan.bounds.left);
        expect(lab.box.x + lab.box.w).toBeLessThanOrEqual(plan.bounds.right);
        expect(lab.box.y).toBeGreaterThanOrEqual(plan.bounds.top);
        expect(lab.box.y + lab.box.h).toBeLessThanOrEqual(plan.bounds.bottom);
      }
    });
    it("a setinha do gasto aponta para a bolinha; o previsto não tem seta", () => {
      const { arrow, dot, box } = plan.spent;
      expect(Math.abs(arrow.tip.x - dot.x)).toBeLessThanOrEqual(DOT_R);
      expect(Math.abs(arrow.tip.y - dot.y)).toBeLessThanOrEqual(DOT_R);
      expect(arrow.tip.x).toBeGreaterThanOrEqual(box.x - 8);
      expect(arrow.tip.x).toBeLessThanOrEqual(box.x + box.w + 0.1);
      expect(plan.expected.arrow).toBeUndefined();
    });
    it("a seta sai de dentro do balão (sem fresta) e a haste é curta", () => {
      expect(arrowJoined(plan.spent)).toBe(true);
      expect(stemLength(plan.spent.arrow)).toBeLessThanOrEqual(MAX_STEM);
    });
  });

  describe("posição por cenário (valores)", () => {
    const planOf = (name) => planRhythmChart(scenarioInput(SCENARIOS[name]));

    it("1 · pontos longe: os dois ficam acima, centralizados no ponto", () => {
      const p = planOf("1 · bem abaixo (dia 27)");
      expect(p.mode).toBe("far");
      expect(p.spent.placement).toBe("above");
      expect(p.expected.placement).toBe("above");
      expect(center(p.spent.box).x).toBeCloseTo(p.spent.dot.x, 5);
      expect(center(p.expected.box).x).toBeCloseTo(p.expected.dot.x, 5);
      expect(p.spent.box.y + p.spent.box.h).toBeLessThan(p.spent.dot.y - DOT_R);
      expect(p.expected.box.y + p.expected.box.h).toBeLessThan(p.expected.dot.y - DOT_R);
      expect(p.reserveRight).toBe(0);
    });
    it("2 · colado: o previsto (mais alto) vai para cima e o gasto para baixo", () => {
      const p = planOf("2 · colado no previsto (dia 18)");
      expect(p.mode).toBe("stacked");
      expect(p.expected.placement).toBe("above");
      expect(p.spent.placement).toBe("below");
      expect(p.reserveRight).toBe(0);
    });
    it("3 · levemente acima: o gasto (mais alto) para cima, o previsto para baixo", () => {
      const p = planOf("3 · levemente acima (dia 20)");
      expect(p.spent.placement).toBe("above");
      expect(p.expected.placement).toBe("below");
      expect(p.expected.box.y).toBeGreaterThan(p.expected.dot.y + DOT_R);
    });
    it("4 · bem acima: gasto para cima, previsto para baixo", () => {
      const p = planOf("4 · bem acima (dia 15)");
      expect(p.spent.placement).toBe("above");
      expect(p.expected.placement).toBe("below");
    });
    it("5 · cruzou: gasto para cima, previsto para baixo", () => {
      const p = planOf("5 · cruzou no meio do mês (dia 22)");
      expect(p.spent.placement).toBe("above");
      expect(p.expected.placement).toBe("below");
      expect(p.reserveRight).toBe(0);
    });
    it("6 · início do mês: os dois à direita do ponto, previsto acima e gasto abaixo, sem margem extra", () => {
      const p = planOf("6 · início do mês (dia 3)");
      expect(p.mode).toBe("side");
      expect(p.spent.placement).toBe("right");
      expect(p.expected.placement).toBe("right");
      expect(p.spent.box.x).toBeGreaterThan(p.spent.dot.x);
      expect(p.expected.box.x).toBeGreaterThan(p.expected.dot.x);
      expect(center(p.expected.box).y).toBeLessThan(center(p.spent.box).y);
      expect(p.reserveRight).toBe(0);
    });
    it("7 · mês encerrado: à direita do fim da linha, com margem reservada só aqui", () => {
      const p = planOf("7 · mês encerrado (dia 30)");
      expect(p.mode).toBe("side");
      expect(p.spent.placement).toBe("right");
      expect(p.expected.placement).toBe("right");
      expect(p.spent.box.x).toBeGreaterThan(p.plot.right);
      expect(p.expected.box.x).toBeGreaterThan(p.plot.right);
      expect(p.reserveRight).toBeGreaterThan(80);
      expect(center(p.expected.box).y).toBeLessThan(center(p.spent.box).y);
    });
    it("pontos colados: a separação parte do meio entre os dois pontos", () => {
      // dois pontos a 10px, rótulos de 22 e 18: precisam de 24px entre os centros
      expect(separateFromMidpoint(100, 110, 18, 22)).toEqual([93, 117]);
      // pontos já longe: cada rótulo fica no seu ponto
      expect(separateFromMidpoint(100, 160, 18, 22)).toEqual([100, 160]);
      // no cenário 6 os dois rótulos ficam em ordem e sem encavalar
      const p = planOf("6 · início do mês (dia 3)");
      expect(center(p.spent.box).y - center(p.expected.box).y).toBeGreaterThanOrEqual(24);
    });
    it("sem margem à direita fora do fim do período: o gráfico usa a largura toda", () => {
      const a = planOf("5 · cruzou no meio do mês (dia 22)");
      const b = planOf("7 · mês encerrado (dia 30)");
      expect(a.plot.right).toBeGreaterThan(b.plot.right + 80);
    });
  });

  /* Caixas (x, y, largura, altura) no SVG de 680×210 — valores conferidos contra a prancha. */
  describe("caixas dos rótulos por cenário (680×210)", () => {
    const round = (b) => [b.x, b.y, b.w, b.h].map(Math.round);
    const GOLD = {
      "1 · bem abaixo (dia 27)": { spent: [555, 121, 97, 22], expected: [548, 22, 110, 18] },
      "2 · colado no previsto (dia 18)": { spent: [359, 104, 109, 22], expected: [355, 60, 110, 18] },
      "3 · levemente acima (dia 20)": { spent: [398, 44, 109, 22], expected: [398, 96, 110, 18] },
      "4 · bem acima (dia 15)": { spent: [291, 39, 109, 22], expected: [290, 117, 110, 18] },
      "5 · cruzou no meio do mês (dia 22)": { spent: [441, 31, 109, 22], expected: [441, 87, 110, 18] },
      "6 · início do mês (dia 3)": { spent: [98, 160, 97, 22], expected: [96, 110, 99, 18] },
      "7 · mês encerrado (dia 30)": { spent: [566, 49, 109, 22], expected: [564, 27, 110, 18] },
    };
    it.each(Object.entries(GOLD))("%s", (name, g) => {
      const p = planRhythmChart(scenarioInput(SCENARIOS[name]));
      expect(round(p.spent.box)).toEqual(g.spent);
      expect(round(p.expected.box)).toEqual(g.expected);
    });
  });

  it("dia 27 em diante só vai para o lado se os pontos estiverem próximos", () => {
    expect(planRhythmChart(scenarioInput(SCENARIOS["1 · bem abaixo (dia 27)"])).mode).toBe("far");
  });

  it("nos dias 1 a 4 sempre vai para o lado", () => {
    for (const day of [1, 2, 3, 4]) {
      const s = { day, spent: 100 * day, shape: (d) => 100 * d };
      expect(planRhythmChart(scenarioInput(s)).mode).toBe("side");
    }
    const day5 = { day: 5, spent: 500, shape: (d) => 100 * d };
    expect(planRhythmChart(scenarioInput(day5)).mode).not.toBe("side");
  });

  it("no celular (largura estreita) os rótulos seguem separados e fora do traçado", () => {
    for (const s of Object.values(SCENARIOS)) {
      const plan = planRhythmChart(scenarioInput(s, 340));
      expect(overlap(plan.spent.box, plan.expected.box)).toBe(false);
      expect(rectHitsPolyline(plan.spent.box, plan.lines.spent, 1.5)).toBe(false);
    }
  });

  /**
   * Regressão (produção, 02/12/2026): no celular, mês fechado no dia 30 com o gasto bem abaixo do
   * previsto, o balão do gasto subia até a linha do "Previsto" e a seta esticava ~62 px até a bolinha.
   */
  it("celular, dia 30, gasto bem abaixo do previsto: o balão fica junto da bolinha, com a seta curta", () => {
    const N = 30;
    const expectedSeries = Array.from({ length: N }, (_, i) => Math.round((9200 * (i + 1)) / N));
    const steps = { 1: 40, 4: 120, 6: 280, 7: 420, 11: 640, 12: 700, 15: 720, 18: 740, 20: 760, 25: 790, 27: 810, 28: 820, 30: 2856 };
    let v = 40;
    const spentSeries = Array.from({ length: N }, (_, i) => (v = steps[i + 1] ?? v));
    const plan = planRhythmChart({
      width: 322, height: 170, day: 30, spentSeries, expectedSeries,
      spentText: "Gasto R$ 2.856", expectedText: "Previsto R$ 9.200",
    });
    expect(stemLength(plan.spent.arrow)).toBeLessThanOrEqual(MAX_STEM);
    expect(arrowJoined(plan.spent)).toBe(true);
    expect(overlap(plan.spent.box, plan.expected.box)).toBe(false);
    expect(rectHitsPolyline(plan.spent.box, plan.lines.spent, 1.5)).toBe(false);
    expect(rectHitsPolyline(plan.spent.box, plan.lines.expected, 1.5)).toBe(false);
  });

  /**
   * Revisão do #442: no celular, dias 2–3, com um gasto grande logo no início do mês, nenhuma
   * posição com haste curta deixa a linha do Previsto livre. A haste pode crescer até HARD_MAX_STEM,
   * mas o balão nunca cobre a linha.
   */
  it("celular, dia 2, gasto grande no início: o balão não cobre a linha e a haste fica no teto", () => {
    const expectedSeries = Array.from({ length: 28 }, (_, i) => Math.round((9200 * (i + 1)) / 28));
    const spentSeries = Array.from({ length: 28 }, (_, i) => (i === 0 ? 796 : i === 1 ? 1314 : null));
    const plan = planRhythmChart({
      width: 322, height: 210, day: 2, spentSeries, expectedSeries,
      spentText: "Gasto R$ 1.314", expectedText: "Previsto R$ 657",
    });
    for (const lab of [plan.spent, plan.expected]) {
      expect(rectHitsPolyline(lab.box, plan.lines.spent, 1.5)).toBe(false);
      expect(rectHitsPolyline(lab.box, plan.lines.expected, 1.5)).toBe(false);
    }
    expect(stemLength(plan.spent.arrow)).toBeLessThanOrEqual(HARD_MAX_STEM);
    expect(arrowJoined(plan.spent)).toBe(true);
    expect(overlap(plan.spent.box, plan.expected.box)).toBe(false);
  });

  it("eixo: o topo do domínio é o maior valor e os ticks são 2 mil, 4 mil", () => {
    const p = planRhythmChart(scenarioInput(SCENARIOS["5 · cruzou no meio do mês (dia 22)"]));
    expect(p.yMax).toBe(4800);
    expect(p.ticks).toEqual([0, 2000, 4000]);
  });

  it("sem previsto (sem renda): só o balão do gasto, também limpo", () => {
    const input = scenarioInput(SCENARIOS["3 · levemente acima (dia 20)"]);
    const plan = planRhythmChart({ ...input, expectedSeries: input.expectedSeries.map(() => null), expectedText: "" });
    expect(plan.expected).toBeNull();
    expect(plan.lines.expected).toEqual([]);
    expect(plan.spent.placement).toBe("above");
    expect(rectHitsPolyline(plan.spent.box, plan.lines.spent, 1.5)).toBe(false);
  });

  it("no celular (altura 170) o balão cabe no topo e na base do gráfico", () => {
    for (const s of Object.values(SCENARIOS)) {
      const plan = planRhythmChart({ ...scenarioInput(s, 340), height: 170 });
      for (const lab of [plan.spent, plan.expected]) {
        expect(lab.box.y).toBeGreaterThanOrEqual(plan.bounds.top);
        expect(lab.box.y + lab.box.h).toBeLessThanOrEqual(plan.bounds.bottom);
      }
      expect(overlap(plan.spent.box, plan.expected.box)).toBe(false);
    }
  });

  /**
   * Propriedade: em QUALQUER largura, altura, mês, dia e razão gasto/previsto, os rótulos
   * ficam dentro do gráfico, separados entre si e fora das duas linhas.
   */
  it("varredura: larguras 340–900, alturas 170/210, meses 28/30/31, todo dia, gasto 0,1×–2× do previsto", () => {
    const income = 4800;
    const bad = [];
    let total = 0;
    let mediumStems = 0;
    for (const width of [322, 340, 420, 600, 680, 900]) {
      for (const height of [170, 210]) {
        for (const N of [28, 30, 31]) {
          const expected = Array.from({ length: N }, (_, i) => Math.round((income * (i + 1)) / N));
          for (let day = 1; day <= N; day += N === 30 ? 1 : 2) {
            for (const ratio of [0.1, 0.5, 0.95, 1, 1.05, 1.5, 2]) {
              const target = expected[day - 1] * ratio;
              const spent = Array.from({ length: N }, (_, i) => (i + 1 <= day ? Math.round((target * (i + 1)) / day) : null));
              const plan = planRhythmChart({
                width, height, day, spentSeries: spent, expectedSeries: expected,
                spentText: `Gasto R$ ${spent[day - 1].toLocaleString("pt-BR")}`,
                expectedText: `Previsto R$ ${expected[day - 1].toLocaleString("pt-BR")}`,
              });
              total += 1;
              const { spent: a, expected: b, bounds } = plan;
              const out = (r) => r.x < bounds.left || r.x + r.w > bounds.right || r.y < bounds.top || r.y + r.h > bounds.bottom;
              const hits = (r) => rectHitsPolyline(r, plan.lines.spent, 1) || rectHitsPolyline(r, plan.lines.expected, 1);
              const longStem = stemLength(a.arrow) > HARD_MAX_STEM || !arrowJoined(a);
              if (stemLength(a.arrow) > MAX_STEM) mediumStems += 1;
              if (longStem || overlap(a.box, b.box, 0) || out(a.box) || out(b.box) || hits(a.box) || hits(b.box)) bad.push(`${width}x${height} N${N} d${day} r${ratio} ${plan.mode}`);
            }
          }
        }
      }
    }
    expect(total).toBeGreaterThan(3000);
    expect(bad.slice(0, 10)).toEqual([]);
    // Haste média só como exceção (seta curta é o normal).
    expect(mediumStems / total).toBeLessThan(0.01);
  });
});

describe("planXTicks — eixo X (1, meio, hoje, fim)", () => {
  it("hoje a dois dias do fim: o fim fica quando há espaço (F-31)", () => {
    expect(planXTicks({ count: 30, today: 28, todayIsNow: true, pxPerDay: 19 })).toEqual([1, 15, 28, 30]);
  });
  it("sem espaço (celular), o hoje vence o fim; o meio cede primeiro", () => {
    expect(planXTicks({ count: 30, today: 28, todayIsNow: true, pxPerDay: 9 })).toEqual([1, 15, 28]);
    expect(planXTicks({ count: 30, today: 29, todayIsNow: true, pxPerDay: 19 })).toEqual([1, 15, 29]);
  });
  it("hoje coincide com o meio: o hoje ocupa o lugar dele", () => {
    expect(planXTicks({ count: 30, today: 15, todayIsNow: true, pxPerDay: 19 })).toEqual([1, 15, 30]);
  });
  it("sem marca de hoje: 1, meio e fim", () => {
    expect(planXTicks({ count: 30, today: 28, todayIsNow: false, pxPerDay: 19 })).toEqual([1, 15, 30]);
  });
  it("hoje = dia 1: o hoje ocupa o 1, e o fim fica (mês de 31 e de 28 dias)", () => {
    expect(planXTicks({ count: 31, today: 1, todayIsNow: true, pxPerDay: 19 })).toEqual([1, 16, 31]);
    expect(planXTicks({ count: 28, today: 1, todayIsNow: true, pxPerDay: 19 })).toEqual([1, 14, 28]);
  });
  it("hoje = último dia: o hoje ocupa o fim", () => {
    expect(planXTicks({ count: 31, today: 31, todayIsNow: true, pxPerDay: 19 })).toEqual([1, 16, 31]);
    expect(planXTicks({ count: 28, today: 28, todayIsNow: true, pxPerDay: 19 })).toEqual([1, 14, 28]);
  });
});
