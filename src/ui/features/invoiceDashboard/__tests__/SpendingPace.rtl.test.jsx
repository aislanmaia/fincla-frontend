// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SpendingPace, paceSummary, alignPace } from "../SpendingPace.jsx";

const m = (v) => ({ amount: v.toFixed(2), currency: "BRL" });
const pt = (day, date, v) => ({ day, date, cumulative: v });
const pace = (over = {}) => ({
  cycle_start: "2026-10-31", cycle_end: "2026-11-30",
  // As the API sends an OPEN invoice: installments are dated at the payment day (after today), so the series leaves them out (874,18 + 764,07 = 1.638,25).
  current: [pt(1, "2026-10-31", 0), pt(10, "2026-11-09", 231.09), pt(28, "2026-11-27", 874.18)],
  previous: { cycle_start: "2026-10-01", cycle_end: "2026-10-30", points: [pt(1, "2026-10-01", 0), pt(28, "2026-10-28", 400.23), pt(30, "2026-10-30", 1164.3)] },
  ...over,
});
const text = (el) => el.textContent.replace(/ /g, " ");

describe("alignPace (FA.19, BUG-04): as duas linhas na mesma base", () => {
  const sums = (list) => list.map((x) => Number(x.cumulative));
  const opts = { installmentsCents: 76407, previousInstallmentsCents: 76407, closed: false };
  it("aberta: a atual soma as parcelas em todos os pontos; a anterior em todos menos o último (que já as tem)", () => {
    const { pace: p, shifted } = alignPace(pace(), opts);
    expect(shifted).toBe(true);
    expect(sums(p.current)).toEqual([764.07, 995.16, 1638.25]);
    expect(sums(p.previous.points)).toEqual([764.07, 1164.3, 1164.3]);
  });
  it("o número sai das séries alinhadas e dá +R$ 473,95 (nos dados do QA: atual 874,18 + 764,07; anterior 400,23 no dia 28 e 1.164,30 no fim)", () => {
    expect(paceSummary({ pace: alignPace(pace(), opts).pace, today: "2026-11-27", closed: false })).toEqual({ day: 28, nowCents: 163825, prevCents: 116430, deltaCents: 47395 });
  });
  it("parcelas da anterior desconhecidas: NENHUMA das duas desloca (cru e coerente), e a diferença é a crua", () => {
    const { pace: p, shifted } = alignPace(pace(), { ...opts, previousInstallmentsCents: null });
    expect(shifted).toBe(false);
    expect(sums(p.current)).toEqual([0, 231.09, 874.18]);
    expect(sums(p.previous.points)).toEqual([0, 400.23, 1164.3]);
    expect(paceSummary({ pace: p, today: "2026-11-27", closed: false }).deltaCents).toBe(87418 - 40023);
  });
  it("fechada, sem parcelas ou ciclo inteiro: cru", () => {
    expect(alignPace(pace(), { ...opts, closed: true }).shifted).toBe(false);
    expect(alignPace(pace(), { ...opts, installmentsCents: null }).shifted).toBe(false);
    expect(alignPace(pace({ current: [pt(1, "2026-10-31", 0), pt(31, "2026-11-30", 1638.25)] }), opts).shifted).toBe(false);
  });
  it("sem ciclo anterior: só a atual desloca", () => {
    const { pace: p } = alignPace(pace({ previous: null }), opts);
    expect(sums(p.current)).toEqual([764.07, 995.16, 1638.25]);
  });
});

describe("paceSummary (FA.20): o mesmo ponto do ciclo anterior", () => {
  it("aberta: usa o dia de hoje no ciclo (28) e a diferença em centavos (+R$ 473,95)", () => {
    expect(paceSummary({ pace: pace(), today: "2026-11-27", closed: false })).toEqual({ day: 28, nowCents: 87418, prevCents: 40023, deltaCents: 47395 });
  });
  it("fechada: usa o último dia do ciclo, não o de hoje", () => {
    expect(paceSummary({ pace: pace(), today: "2026-12-20", closed: true }).day).toBe(28);
  });
  it("sem ciclo anterior a diferença é null (nunca 0)", () => {
    expect(paceSummary({ pace: pace({ previous: null }), today: "2026-11-27", closed: false }).deltaCents).toBeNull();
  });
  it("sem pontos devolve null", () => {
    expect(paceSummary({ pace: pace({ current: [] }), today: "2026-11-27", closed: false })).toBeNull();
  });
});

describe("SpendingPace (FA.19–FA.25)", () => {
  afterEach(cleanup);
  const props = { pace: pace(), today: "2026-11-27", year: 2026, month: 11, currency: "BRL", color: "#7C3AED", installmentsCents: 76407, previousInstallmentsCents: 76407, averageCents: 132585 };

  it("escreve a frase, o apoio, a legenda e o rodapé do gabarito", () => {
    render(<SpendingPace {...props} />);
    const section = screen.getByTestId("spending-pace");
    const t = text(section);
    expect(t).toContain("Acumulado por dia do ciclo · começa nos R$ 764,07 de parcelas já garantidas");
    expect(t).toContain("Até hoje, R$ 473,95 a mais que outubro no mesmo ponto do ciclo.");
    expect(t).toContain("Novembro (esta fatura)");
    expect(t).toContain("Novembro · R$ 1.638,25");
    expect(t).toContain("Outubro · R$ 1.164,30");
    expect(t).toContain("hoje · 27/11");
    expect(t).toContain("Média de 6 meses: R$ 1.325,85");
  });

  it("o trecho 'a mais' é vermelho profundo; 'a menos' é verde", () => {
    const { rerender } = render(<SpendingPace {...props} />);
    expect(screen.getByText("R$ 473,95 a mais").style.color).toBe("rgb(185, 28, 28)");
    rerender(<SpendingPace {...props} pace={pace({ previous: { cycle_start: "x", cycle_end: "y", points: [pt(28, "2026-10-28", 2000)] } })} />);
    expect(screen.getByText("R$ 361,75 a menos").style.color).toBe("rgb(4, 120, 87)");
  });

  it("sem parcelas garantidas e sem média, omite as duas frases (ausência não vira R$ 0,00)", () => {
    render(<SpendingPace {...props} installmentsCents={null} averageCents={null} />);
    const t = text(screen.getByTestId("spending-pace"));
    expect(t).not.toContain("começa nos");
    expect(t).not.toContain("Média de 6 meses");
    expect(t).not.toContain("R$ 0,00");
  });

  it("sem ciclo anterior não escreve a frase da diferença nem a legenda de outubro", () => {
    render(<SpendingPace {...props} pace={pace({ previous: null })} />);
    const t = text(screen.getByTestId("spending-pace"));
    expect(t).not.toContain("no mesmo ponto do ciclo");
    expect(t).not.toContain("Outubro");
  });

  it("ciclo ainda sem pontos diz 'O ciclo ainda não começou.'", () => {
    render(<SpendingPace {...props} pace={pace({ current: [], previous: null })} />);
    expect(screen.getByText("O ciclo ainda não começou.")).toBeTruthy();
  });
});

describe("SpendingPace: o desenho não contradiz o número", () => {
  afterEach(cleanup);
  const num = (str) => str.match(/-?\d+(\.\d+)?/g).map(Number);
  it("a distância vertical entre as linhas hoje (dia 28) corresponde ao '+R$ 473,95' escrito", () => {
    const { container } = render(<SpendingPace pace={pace()} today="2026-11-27" year={2026} month={11} currency="BRL" color="#7C3AED" installmentsCents={76407} previousInstallmentsCents={76407} />);
    const paths = [...container.querySelectorAll("path")];
    const prevD = paths.find((p) => p.getAttribute("stroke") === "#CBD5E1" || p.getAttribute("stroke-width") === "2").getAttribute("d");
    const cy = Number(container.querySelector("circle").getAttribute("cy"));
    const vs = [...prevD.matchAll(/V(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
    const prevY = vs[0]; // dia 28 (2º ponto da anterior; o 1º é o "M")
    const scale = (240 - 16 - 28) / 1638.25; // viewBox px por real; o máximo é a atual alinhada
    expect(text(container)).toContain("R$ 473,95 a mais");
    expect((prevY - cy) / scale).toBeCloseTo(473.95, 1);
  });
});

describe("SpendingPace: eixo X sem sobreposição (BUG-05)", () => {
  afterEach(cleanup);
  // Ciclo real do Principal: 06/11–05/12, 30 dias; hoje 03/12 = dia 28.
  const cycle = { cycle_start: "2026-11-06", cycle_end: "2026-12-05", current: [pt(1, "2026-11-06", 0), pt(28, "2026-12-03", 874.18)],
    previous: { cycle_start: "2026-10-06", cycle_end: "2026-11-05", points: [pt(1, "2026-10-06", 0), pt(30, "2026-11-04", 1164.3)] } };
  const base = { pace: cycle, year: 2026, month: 12, currency: "BRL", color: "#7C3AED", installmentsCents: null, averageCents: null };
  const axis = () => ({ today: screen.getByTestId("pace-today"), end: screen.queryByTestId("pace-end") });

  it("hoje a 2 dias do fim: 'hoje · 03/12' acaba no ponto (text-anchor end) e a data do fim continua lá", () => {
    render(<SpendingPace {...base} today="2026-12-03" />);
    const { today, end } = axis();
    expect(today.textContent).toBe("hoje · 03/12");
    expect(today.getAttribute("text-anchor")).toBe("end");
    expect(end?.textContent).toBe("05/12");
  });
  it("hoje no meio do ciclo: centrado, como no gabarito", () => {
    render(<SpendingPace {...base} pace={{ ...cycle, current: [pt(1, "2026-11-06", 0), pt(15, "2026-11-20", 400)] }} today="2026-11-20" />);
    expect(axis().today.getAttribute("text-anchor")).toBe("middle");
  });
  it("hoje no último dia do ciclo: a data do fim sai (é a mesma de hoje) e nada se sobrepõe", () => {
    render(<SpendingPace {...base} pace={{ ...cycle, current: [pt(1, "2026-11-06", 0), pt(30, "2026-12-05", 900)] }} today="2026-12-05" />);
    const { today, end } = axis();
    expect(today.textContent).toContain("hoje");
    expect(end).toBeNull();
  });
  it("fatura fechada: sem 'hoje', com início e fim", () => {
    render(<SpendingPace {...base} closed today="2026-12-20" />);
    expect(screen.queryByTestId("pace-today")).toBeNull();
    expect(screen.getByTestId("pace-end").textContent).toBe("05/12");
  });
});

describe("SpendingPace: rótulos do eixo no tamanho do token em qualquer largura (OBS-04)", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });
  const props = { pace: pace(), today: "2026-11-27", year: 2026, month: 11, currency: "BRL", color: "#7C3AED", installmentsCents: 76407, previousInstallmentsCents: 76407 };
  // The SVG scales with the box (viewBox 706 wide): the label size in viewBox units must undo that, so it is the token size on screen.
  const withWidth = (px) => vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => ({ width: px, height: 120, top: 0, left: 0, right: px, bottom: 120, x: 0, y: 0, toJSON() {} }));
  const size = (id, ui) => Number(ui.container.querySelector(`[data-testid="${id}"]`).style.fontSize.replace("px", ""));
  const onScreen = (id, ui, boxPx) => size(id, ui) * (boxPx / 706);

  it.each([[706, false, 12, 12], [353, false, 12, 12], [358, true, 10, 10], [706, true, 10, 10]])("caixa de %i px (celular=%s): início/fim %i px e hoje %i px na tela", (boxPx, compact, dates, today) => {
    withWidth(boxPx);
    const ui = render(<SpendingPace {...props} compact={compact} />);
    expect(onScreen("pace-start", ui, boxPx)).toBeCloseTo(dates, 1);
    expect(onScreen("pace-today", ui, boxPx)).toBeCloseTo(today, 1);
    expect(ui.container.querySelector('[data-testid="pace-today"]').textContent).toContain("hoje · 27/11");
  });

  it("o 'hoje' e o fim não se sobrepõem na caixa estreita (os dois, ou o 'hoje' encurtado)", () => {
    withWidth(353);
    const ui = render(<SpendingPace {...props} compact today="2026-11-30" pace={pace({ current: [pt(1, "2026-10-31", 0), pt(30, "2026-11-29", 874.18)] })} />);
    const today = ui.container.querySelector('[data-testid="pace-today"]');
    expect(today).toBeTruthy();
    const end = ui.container.querySelector('[data-testid="pace-end"]');
    if (end) {
      const w = (el) => el.textContent.length * 0.6 * Number(el.style.fontSize.replace("px", ""));
      const x = (el) => Number(el.getAttribute("x"));
      const from = today.getAttribute("text-anchor") === "end" ? x(today) - w(today) : x(today) - w(today) / 2;
      const to = today.getAttribute("text-anchor") === "end" ? x(today) : x(today) + w(today) / 2;
      expect(to).toBeLessThanOrEqual(x(end) - w(end));
      expect(from).toBeLessThan(to);
    }
  });

  it.each([[706, 13, 12], [353, 13, 12]])("rótulos de valor: caixa de %i px, 13 px (mês) e 12 px (anterior) na tela, dentro do desenho e sem se tocar", (boxPx, cur, prev) => {
    withWidth(boxPx);
    const ui = render(<SpendingPace {...props} compact={boxPx < 500} />);
    const current = ui.container.querySelector('[data-testid="pace-label-current"]');
    const previous = ui.container.querySelector('[data-testid="pace-label-previous"]');
    expect(current.textContent).toBe("Novembro · R$ 1.638,25");
    expect(previous.textContent).toBe("Outubro · R$ 1.164,30");
    expect(onScreen("pace-label-current", ui, boxPx)).toBeCloseTo(cur, 1);
    expect(onScreen("pace-label-previous", ui, boxPx)).toBeCloseTo(prev, 1);
    const box = (el) => {
      const w = el.textContent.length * 0.6 * Number(el.style.fontSize.replace("px", "")); // the component's own conservative estimate
      const x = Number(el.getAttribute("x"));
      return el.getAttribute("text-anchor") === "end" ? { l: x - w, r: x, y: Number(el.getAttribute("y")) } : { l: x, r: x + w, y: Number(el.getAttribute("y")) };
    };
    const a = box(current), b = box(previous);
    for (const t of [a, b]) { expect(t.l).toBeGreaterThanOrEqual(0); expect(t.r).toBeLessThanOrEqual(706); }
    const hOf = (el) => Number(el.style.fontSize.replace("px", ""));
    const overlapX = a.l < b.r && b.l < a.r;
    const overlapY = Math.abs(a.y - b.y) < Math.max(hOf(current), hOf(previous));
    expect(overlapX && overlapY).toBe(false);
  });

  it.each([[318], [288]])("rótulos de valor com o ponto no meio do ciclo (dia 20 de 30), caixa de %i px: inteiros dentro do desenho, sem tocar um no outro nem no 'hoje'", (boxPx) => {
    withWidth(boxPx);
    const mid = pace({ current: [pt(1, "2026-10-31", 0), pt(10, "2026-11-09", 231.09), pt(20, "2026-11-19", 874.18)] });
    const ui = render(<SpendingPace {...props} compact today="2026-11-19" pace={mid} />);
    const current = ui.container.querySelector('[data-testid="pace-label-current"]');
    const previous = ui.container.querySelector('[data-testid="pace-label-previous"]');
    const hoje = ui.container.querySelector('[data-testid="pace-today"]');
    const size = (el) => Number(el.style.fontSize.replace("px", ""));
    const box = (el) => {
      const w = el.textContent.length * 0.6 * size(el); // the component's own conservative estimate
      const x = Number(el.getAttribute("x"));
      const a = el.getAttribute("text-anchor");
      const l = a === "end" ? x - w : a === "middle" ? x - w / 2 : x;
      return { l, r: l + w, top: Number(el.getAttribute("y")) - size(el), bottom: Number(el.getAttribute("y")) };
    };
    const [a, b, h] = [current, previous, hoje].map(box);
    for (const t of [a, b]) { expect(t.l).toBeGreaterThanOrEqual(2 - 0.01); expect(t.r).toBeLessThanOrEqual(706); }
    const hit = (p, q) => p.l < q.r && q.l < p.r && p.top < q.bottom && q.top < p.bottom;
    expect(hit(a, b)).toBe(false);
    expect(hit(a, h)).toBe(false);
    expect(hit(b, h)).toBe(false);
  });
});

describe("SpendingPace: começo e fim do ciclo (D3): 'hoje' tem prioridade e o outro extremo continua", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });
  const withWidth = (px) => vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => ({ width: px, height: 120, top: 0, left: 0, right: px, bottom: 120, x: 0, y: 0, toJSON() {} }));
  // Ciclo 02/12–01/01 (31 dias); a série anterior vai até o dia 31 e dá o comprimento do eixo.
  const cycle = (day) => ({ cycle_start: "2026-12-02", cycle_end: "2027-01-01",
    current: [pt(1, "2026-12-02", 0), pt(day, `2026-12-${String(day + 1).padStart(2, "0")}`, 120)],
    previous: { cycle_start: "2026-11-02", cycle_end: "2026-12-01", points: [pt(1, "2026-11-02", 0), pt(31, "2026-12-01", 900)] } });
  const props = { year: 2027, month: 1, currency: "BRL", color: "#7C3AED", installmentsCents: null, averageCents: null };
  const sizeOf = (el) => Number(el.style.fontSize.replace("px", ""));
  const range = (el) => {
    const w = el.textContent.length * 0.6 * sizeOf(el);
    const x = Number(el.getAttribute("x"));
    const a = el.getAttribute("text-anchor");
    const from = a === "end" ? x - w : a === "middle" ? x - w / 2 : x;
    return { from, to: from + w };
  };

  it.each([[706], [1000], [1300]])("dia 3 de 31, caixa de %i px: 'hoje' e a data do fim aparecem, nada se sobrepõe", (boxPx) => {
    withWidth(boxPx);
    const ui = render(<SpendingPace {...props} pace={cycle(3)} today="2026-12-04" />);
    const q = (id) => ui.container.querySelector(`[data-testid="${id}"]`);
    expect(q("pace-today").textContent).toContain("hoje");
    expect(q("pace-end").textContent).toBe("01/01");
    const shown = ["pace-start", "pace-today", "pace-end"].map(q).filter(Boolean).map(range);
    for (let i = 0; i < shown.length; i += 1) for (let j = i + 1; j < shown.length; j += 1) expect(shown[i].from < shown[j].to && shown[j].from < shown[i].to).toBe(false);
  });

  it("dia 3 de 31 na caixa de 706 px: o início sai (colide com 'hoje') e o fim fica", () => {
    withWidth(706);
    const ui = render(<SpendingPace {...props} pace={cycle(3)} today="2026-12-04" />);
    expect(ui.container.querySelector('[data-testid="pace-start"]')).toBeNull();
    expect(ui.container.querySelector('[data-testid="pace-end"]')).not.toBeNull();
  });

  it("dia 29 de 31 na caixa de 706 px: 'hoje' e o início ficam e nada se sobrepõe; dia 30: só o fim sai (colide)", () => {
    withWidth(706);
    const a = render(<SpendingPace {...props} pace={cycle(29)} today="2026-12-30" />);
    const q = (ui, id) => ui.container.querySelector(`[data-testid="${id}"]`);
    expect(q(a, "pace-today").textContent).toContain("hoje");
    expect(q(a, "pace-start").textContent).toBe("02/12");
    const shown = ["pace-start", "pace-today", "pace-end"].map((id) => q(a, id)).filter(Boolean).map(range);
    for (let i = 0; i < shown.length; i += 1) for (let j = i + 1; j < shown.length; j += 1) expect(shown[i].from < shown[j].to && shown[j].from < shown[i].to).toBe(false);
    cleanup();
    const b = render(<SpendingPace {...props} pace={cycle(30)} today="2026-12-31" />);
    expect(q(b, "pace-start").textContent).toBe("02/12");
    expect(q(b, "pace-end")).toBeNull();
  });
});
