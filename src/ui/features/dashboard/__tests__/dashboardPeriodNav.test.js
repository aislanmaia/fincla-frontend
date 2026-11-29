import { describe, expect, it } from "vitest";
import {
  canShiftPeriod,
  formatPeriodBadge,
  formatPeriodDates,
  periodFooterText,
  periodLabelFor,
  periodState,
  presetDisplayRange,
  selectionForRange,
  shiftPeriod,
} from "../dashboardPeriodNav.js";

// Hoje, como nas pranchas: 28/11/2026.
const TODAY = "2026-11-28";

describe("periodState", () => {
  it("is 'em andamento' when the range reaches today and 'encerrado' otherwise", () => {
    expect(periodState({ start: "2026-11-01", end: "2026-11-28" }, TODAY)).toBe("em andamento");
    expect(periodState({ start: "2026-11-01", end: "2026-11-30" }, TODAY)).toBe("em andamento");
    expect(periodState({ start: "2026-10-01", end: "2026-10-31" }, TODAY)).toBe("encerrado");
    expect(periodState({ start: "2026-09-12", end: "2026-11-27" }, TODAY)).toBe("encerrado");
  });
});

describe("formatPeriodDates / formatPeriodBadge", () => {
  it("writes exact days, as in the board", () => {
    expect(formatPeriodDates({ start: "2026-10-01", end: "2026-10-31" }, TODAY)).toBe("01/10 – 31/10");
    expect(formatPeriodBadge({ start: "2026-10-01", end: "2026-10-31" }, TODAY)).toBe("01/10 – 31/10 · encerrado");
    expect(formatPeriodBadge({ start: "2026-11-01", end: "2026-11-28" }, TODAY)).toBe("01/11 – 28/11 · em andamento");
  });

  it("shows the two-digit year on the start when it is in another year than the end", () => {
    expect(formatPeriodDates({ start: "2025-12-01", end: "2026-11-28" }, TODAY)).toBe("01/12/25 – 28/11");
  });

  it("shows the year on both ends when the range ends before the current year", () => {
    expect(formatPeriodDates({ start: "2025-10-01", end: "2025-10-31" }, TODAY)).toBe("01/10/25 – 31/10/25");
  });
});

describe("presetDisplayRange (the dates each shortcut will use, cut at today)", () => {
  const dates = (id) => formatPeriodDates(presetDisplayRange(id, TODAY), TODAY);
  it.each([
    ["este_mes", "01/11 – 28/11"],
    ["mes_passado", "01/10 – 31/10"],
    ["ultimos_30", "30/10 – 28/11"],
    ["tres_meses", "01/09 – 28/11"],
    ["seis_meses", "01/06 – 28/11"],
    ["doze_meses", "01/12/25 – 28/11"],
    ["ano_ytd", "01/01 – 28/11"],
  ])("%s -> %s", (id, text) => {
    expect(dates(id)).toBe(text);
  });
});

describe("shiftPeriod (the arrows)", () => {
  it("walks a whole month month by month, not 31 days", () => {
    expect(shiftPeriod({ start: "2026-10-01", end: "2026-10-31" }, -1, TODAY)).toEqual({ start: "2026-09-01", end: "2026-09-30" });
    expect(shiftPeriod({ start: "2026-03-01", end: "2026-03-31" }, -1, TODAY)).toEqual({ start: "2026-02-01", end: "2026-02-28" });
    expect(shiftPeriod({ start: "2026-09-01", end: "2026-09-30" }, 1, TODAY)).toEqual({ start: "2026-10-01", end: "2026-10-31" });
  });

  it("enters the current month cut at today", () => {
    expect(shiftPeriod({ start: "2026-10-01", end: "2026-10-31" }, 1, TODAY)).toEqual({ start: "2026-11-01", end: "2026-11-28" });
  });

  it("treats the current month cut at today as a whole month going back", () => {
    expect(shiftPeriod({ start: "2026-11-01", end: "2026-11-28" }, -1, TODAY)).toEqual({ start: "2026-10-01", end: "2026-10-31" });
    // o mês inteiro ainda não acabado (preset de dados) também
    expect(shiftPeriod({ start: "2026-11-01", end: "2026-11-30" }, -1, TODAY)).toEqual({ start: "2026-10-01", end: "2026-10-31" });
  });

  it("walks 19 days by 19 days (the board's 12/09 - 30/09 example)", () => {
    const r = { start: "2026-09-12", end: "2026-09-30" };
    expect(shiftPeriod(r, -1, TODAY)).toEqual({ start: "2026-08-24", end: "2026-09-11" });
    expect(shiftPeriod(r, 1, TODAY)).toEqual({ start: "2026-10-01", end: "2026-10-19" });
  });

  it("cuts a next range that would pass today", () => {
    expect(shiftPeriod({ start: "2026-11-01", end: "2026-11-19" }, 1, TODAY)).toEqual({ start: "2026-11-20", end: "2026-11-28" });
  });

  it("has no next when the range ends today or the next one would start after today", () => {
    expect(shiftPeriod({ start: "2026-11-10", end: "2026-11-28" }, 1, TODAY)).toBeNull();
    expect(canShiftPeriod({ start: "2026-11-10", end: "2026-11-28" }, 1, TODAY)).toBe(false);
    expect(shiftPeriod({ start: "2026-11-01", end: "2026-11-28" }, 1, TODAY)).toBeNull();
    expect(canShiftPeriod({ start: "2026-10-01", end: "2026-10-31" }, 1, TODAY)).toBe(true);
  });

  it("always has a previous one", () => {
    expect(canShiftPeriod({ start: "2026-11-10", end: "2026-11-28" }, -1, TODAY)).toBe(true);
  });
});

describe("periodLabelFor", () => {
  it("names the shortcut", () => {
    expect(periodLabelFor("mes_passado", { start: "2026-10-01", end: "2026-10-31" })).toBe("Mês passado");
    expect(periodLabelFor("ultimos_30", { start: "2026-10-30", end: "2026-11-28" })).toBe("30 dias");
  });
  it("names a whole month in a custom range and falls back to 'Período…'", () => {
    expect(periodLabelFor("personalizado", { start: "2026-09-01", end: "2026-09-30" })).toBe("Setembro");
    expect(periodLabelFor("personalizado", { start: "2026-09-12", end: "2026-09-30" })).toBe("Período…");
    // o mês corrente cortado em hoje também é "mês inteiro"
    expect(periodLabelFor("personalizado", { start: "2026-11-01", end: "2026-11-28" }, TODAY)).toBe("Novembro");
    expect(periodLabelFor("personalizado", { start: "2026-11-01", end: "2026-11-20" }, TODAY)).toBe("Período…");
    expect(periodLabelFor("personalizado", { start: "2026-09-01", end: "2026-10-31" })).toBe("Período…");
  });
});

describe("selectionForRange", () => {
  it("never turns a range back into a shortcut: arrows always land on a custom range", () => {
    expect(selectionForRange({ start: "2026-11-01", end: "2026-11-28" })).toEqual({
      presetId: "personalizado", start: "2026-11-01", end: "2026-11-28",
    });
    expect(selectionForRange({ start: "2026-09-01", end: "2026-09-30" })).toEqual({
      presetId: "personalizado", start: "2026-09-01", end: "2026-09-30",
    });
  });
});

describe("periodFooterText (the Personalizado footer)", () => {
  it("says days, state and the day of the balance", () => {
    expect(periodFooterText({ start: "2026-09-12", end: "2026-09-30" }, TODAY)).toBe("19 dias · encerrado · saldo em 30/09");
    expect(periodFooterText({ start: "2026-11-10", end: "2026-11-28" }, TODAY)).toBe("19 dias · em andamento · saldo de hoje");
    expect(periodFooterText({ start: "2026-11-28", end: "2026-11-28" }, TODAY)).toBe("1 dia · em andamento · saldo de hoje");
  });
});
