import { describe, expect, it } from "vitest";
import { netSpent, upToTodayRange } from "../spendToDate.js";

describe("upToTodayRange: o recorte 'até hoje' só existe com hoje DENTRO do período e antes do fim", () => {
  it.each([
    ["mês corrente em andamento", { start: "2026-11-01", end: "2026-11-30" }, "2026-11-10", { start: "2026-11-01", end: "2026-11-10" }],
    ["primeiro dia do período", { start: "2026-11-01", end: "2026-11-30" }, "2026-11-01", { start: "2026-11-01", end: "2026-11-01" }],
    ["último dia: já é o período inteiro", { start: "2026-11-01", end: "2026-11-30" }, "2026-11-30", null],
    ["período encerrado", { start: "2026-10-01", end: "2026-10-31" }, "2026-11-10", null],
    ["período futuro", { start: "2026-12-01", end: "2026-12-31" }, "2026-11-10", null],
    ["vários meses com hoje no meio", { start: "2026-09-01", end: "2026-11-30" }, "2026-11-10", { start: "2026-09-01", end: "2026-11-10" }],
    ["sem intervalo", null, "2026-11-10", null],
  ])("%s", (_name, range, today, expected) => {
    expect(upToTodayRange(range, today)).toEqual(expected);
  });
});

describe("netSpent: bruto menos estorno, sem ficar abaixo de zero e sem virar zero quando falta o total", () => {
  it.each([
    [{ total_expenses: 1500, total_refunds: 200 }, 1300],
    [{ total_expenses: 1500 }, 1500],
    [{ total_expenses: 100, total_refunds: 250 }, 0],
    [{ total_expenses: 1500.55, total_refunds: 0.25 }, 1500.3],
    [{ total_expenses: null, total_refunds: 10 }, null],
    [null, null],
  ])("%j -> %s", (summary, expected) => {
    const got = netSpent(summary);
    if (expected === null) expect(got).toBeNull();
    else expect(got).toBeCloseTo(expected, 2);
  });
});
