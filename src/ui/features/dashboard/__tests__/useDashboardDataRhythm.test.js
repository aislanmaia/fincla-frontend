import { describe, expect, it } from "vitest";
import { buildRhythmChart } from "../useDashboardData.js";

/**
 * fincla-frontend#331: a forma da curva "real" do Ritmo de Gastos vinha da soma
 * nominal do dia — US$ 100 contavam como R$ 100. A curva é escalada para o total
 * convertido, então o fim batia e o meio mentia.
 */
const RATES = [{ base: "USD", quote: "BRL", rate: "5.0000000000", quoted_on: "2026-10-31" }];
const exp = (date, value, currency) => ({ type: "expense", date, value, value_currency: currency });
const SUMMARY = { total_expenses: 600, total_income: 1000 };

describe("buildRhythmChart — moedas (#331)", () => {
  it("o 1º dia (R$ 100) pesa 100 de 600, não 300 como na soma nominal", () => {
    const { series } = buildRhythmChart(
      [exp("2026-10-01", 100, "BRL"), exp("2026-10-02", 100, "USD")],
      SUMMARY, "2026-10-01", "2026-10-31", "BRL", RATES,
    );
    expect(series[0].real).toBe(100);
    expect(series[1].real).toBe(600);
  });

  it("sem taxa para a moeda estrangeira, a curva não é desenhada", () => {
    const { series } = buildRhythmChart(
      [exp("2026-10-01", 100, "BRL"), exp("2026-10-02", 100, "USD")],
      SUMMARY, "2026-10-01", "2026-10-31", "BRL", [],
    );
    expect(series).toEqual([]);
  });
});

describe("buildRhythmChart — centavos preservados (F-44)", () => {
  it("diário: o ponto de hoje é o total do período com centavos", () => {
    const { series } = buildRhythmChart(
      [exp("2026-10-01", 1000, "BRL"), exp("2026-10-02", 730.25, "BRL")],
      { total_expenses: 1730.25, total_income: 5000 }, "2026-10-01", "2026-10-31", "BRL", [],
    );
    expect(series[1].real).toBe(1730.25);
  });

  it("semanal (período longo): também sem arredondar para o real", () => {
    const { rhythmMode, series } = buildRhythmChart(
      [exp("2026-01-05", 1000, "BRL"), exp("2026-03-02", 730.25, "BRL")],
      { total_expenses: 1730.25, total_income: 9000 }, "2026-01-01", "2026-04-30", "BRL", [],
    );
    expect(rhythmMode).toBe("weekly");
    const reals = series.map((p) => p.real).filter((v) => v != null);
    expect(reals.at(-1)).toBe(1730.25);
  });
});
