// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SpendingPace, paceSummary, withGuaranteedInstallments } from "../SpendingPace.jsx";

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

describe("withGuaranteedInstallments (FA.19, BUG-04)", () => {
  const sums = (p) => p.current.map((x) => Number(x.cumulative));
  it("fatura aberta com a série cortada em hoje: toda a série começa nas parcelas garantidas", () => {
    expect(sums(withGuaranteedInstallments(pace(), 76407, false))).toEqual([764.07, 995.16, 1638.25]);
  });
  it("fechada, sem parcelas ou ciclo inteiro: a série fica como veio (parcela já está no último ponto)", () => {
    expect(sums(withGuaranteedInstallments(pace(), 76407, true))).toEqual([0, 231.09, 874.18]);
    expect(sums(withGuaranteedInstallments(pace(), null, false))).toEqual([0, 231.09, 874.18]);
    const full = pace({ current: [pt(1, "2026-10-31", 0), pt(31, "2026-11-30", 1638.25)] });
    expect(sums(withGuaranteedInstallments(full, 76407, false))).toEqual([0, 1638.25]);
  });
  it("a diferença sai da série CRUA: 874,18 − 400,23 = +R$ 473,95 (deslocar só a atual daria +R$ 1.238,02)", () => {
    expect(paceSummary({ pace: pace(), today: "2026-11-27", closed: false })).toEqual({ day: 28, nowCents: 87418, prevCents: 40023, deltaCents: 47395 });
    const shifted = withGuaranteedInstallments(pace(), 76407, false);
    expect(paceSummary({ pace: shifted, today: "2026-11-27", closed: false }).deltaCents).toBe(163825 - 40023);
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
  const props = { pace: pace(), today: "2026-11-27", year: 2026, month: 11, currency: "BRL", color: "#7C3AED", installmentsCents: 76407, averageCents: 132585 };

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
    expect(screen.getByText("R$ 1.125,82 a menos").style.color).toBe("rgb(4, 120, 87)");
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
