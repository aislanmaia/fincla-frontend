import { describe, expect, it } from "vitest";
import { closedPeriodChipLabel, closedPeriodName, closedPeriodStatement, closedBalanceCaptionDate } from "../closedPeriod.js";

const TODAY = "2026-11-28";
const fmt = { whole: (v) => `R$ ${Math.round(Math.abs(v))}`, signed: (v) => (v < 0 ? `−R$ ${Math.abs(v).toFixed(2).replace(".", ",")}` : `R$ ${v.toFixed(2).replace(".", ",")}`) };

describe("nome do período encerrado", () => {
  it("mês inteiro: o nome do mês; de outro ano leva o ano", () => {
    expect(closedPeriodName({ start: "2026-10-01", end: "2026-10-31" }, TODAY)).toBe("Outubro");
    expect(closedPeriodName({ start: "2025-10-01", end: "2025-10-31" }, TODAY)).toBe("Outubro de 2025");
  });
  it("outros intervalos: as datas", () => {
    expect(closedPeriodName({ start: "2026-09-12", end: "2026-09-30" }, TODAY)).toBe("12/09 – 30/09");
    expect(closedPeriodName({ start: "2026-09-01", end: "2026-09-29" }, TODAY)).toBe("01/09 – 29/09");
  });
  it("etiqueta do card: mês inteiro × outros", () => {
    expect(closedPeriodChipLabel({ start: "2026-10-01", end: "2026-10-31" })).toBe("Mês encerrado");
    expect(closedPeriodChipLabel({ start: "2026-09-12", end: "2026-09-30" })).toBe("Período encerrado");
  });
  it("data do saldo: dd/mm, com o ano quando não é o de hoje", () => {
    expect(closedBalanceCaptionDate("2026-10-31", TODAY)).toBe("31/10");
    expect(closedBalanceCaptionDate("2025-12-31", TODAY)).toBe("31/12/25");
  });
});

describe("frase do período encerrado", () => {
  const month = { start: "2026-10-01", end: "2026-10-31" };
  it("a menos que o previsto", () => {
    const s = closedPeriodStatement({ range: month, today: TODAY, pace: { diff: -613, points: -12.8 }, paceTone: "green", result: 613, fmt });
    expect(s.segments).toEqual([{ text: "Outubro fechou", strong: true }, { text: " com R$ 613 a menos que o previsto." }]);
    expect(s.strongTone).toBe("green");
    expect(s.action).toBeNull();
  });
  it("a mais que o previsto", () => {
    const s = closedPeriodStatement({ range: month, today: TODAY, pace: { diff: 640, points: 13 }, paceTone: "red", result: -640, fmt });
    expect(s.segments[1].text).toBe(" com R$ 640 a mais que o previsto.");
    expect(s.strongTone).toBe("red");
  });
  it("sem renda no perfil: resultado do período", () => {
    const s = closedPeriodStatement({ range: month, today: TODAY, pace: null, paceTone: null, result: 613, fmt });
    expect(s.segments[1].text).toBe(" com resultado de R$ 613,00.");
    expect(s.strongTone).toBeNull();
  });
  it("intervalo: 'O período de 12/09 a 30/09 fechou'", () => {
    const s = closedPeriodStatement({ range: { start: "2026-09-12", end: "2026-09-30" }, today: TODAY, pace: null, paceTone: null, result: 613, fmt });
    expect(s.segments[0]).toEqual({ text: "O período de 12/09 a 30/09 fechou", strong: true });
  });
  it("sem lançamentos ou totais desconhecidos: sem frase (nunca zero)", () => {
    expect(closedPeriodStatement({ range: month, today: TODAY, pace: null, paceTone: null, result: null, fmt })).toBeNull();
    expect(closedPeriodStatement({ range: month, today: TODAY, pace: null, paceTone: null, result: 0, noActivity: true, fmt })).toBeNull();
  });
});

describe("casos-limite da frase", () => {
  const month = { start: "2026-10-01", end: "2026-10-31" };
  it("diferença zero cai no resultado do período", () => {
    const s = closedPeriodStatement({ range: month, today: TODAY, pace: { diff: 0, points: 0 }, paceTone: "green", result: 120, fmt });
    expect(s.segments[1].text).toBe(" com resultado de R$ 120,00.");
    expect(s.strongTone).toBeNull();
  });
  it("diferença que arredonda para zero também", () => {
    const s = closedPeriodStatement({ range: month, today: TODAY, pace: { diff: 0.3, points: 0 }, paceTone: "amber", result: 120, fmt });
    expect(s.segments[1].text).toBe(" com resultado de R$ 120,00.");
  });
  it("resultado negativo sem renda leva o sinal", () => {
    const s = closedPeriodStatement({ range: month, today: TODAY, pace: null, paceTone: null, result: -200, fmt });
    expect(s.segments[1].text).toBe(" com resultado de −R$ 200,00.");
  });
  it("mês de outro ano: o nome leva o ano", () => {
    const s = closedPeriodStatement({ range: { start: "2025-10-01", end: "2025-10-31" }, today: TODAY, pace: null, paceTone: null, result: 1, fmt });
    expect(s.segments[0].text).toBe("Outubro de 2025 fechou");
  });
  it("intervalo que cruza o ano: os dois extremos levam o ano", () => {
    const range = { start: "2025-12-20", end: "2026-01-10" };
    const s = closedPeriodStatement({ range, today: TODAY, pace: null, paceTone: null, result: 1, fmt });
    expect(s.segments[0].text).toBe("O período de 20/12/25 a 10/01/26 fechou");
    expect(closedPeriodName(range, TODAY)).toBe("20/12/25 – 10/01/26");
  });
  it("intervalo de outro ano inteiro leva o ano nos dois", () => {
    expect(closedPeriodName({ start: "2025-03-05", end: "2025-03-20" }, TODAY)).toBe("05/03/25 – 20/03/25");
  });
});
