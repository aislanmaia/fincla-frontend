import { describe, expect, it } from "vitest";
import { existedInMonth } from "../useBudgetHistory.js";

describe("existedInMonth: orçamento criado hoje não ganha barras de meses anteriores", () => {
  it.each([
    ["criado antes do mês", "2026-07-15T10:00:00", "2026-08-01", true],
    ["criado no último dia do mês", "2026-08-31T23:00:00", "2026-08-01", true],
    ["criado no 1º dia do mês seguinte", "2026-09-01T00:10:00", "2026-08-01", false],
    ["criado hoje, mês passado", "2026-11-20T09:00:00", "2026-10-01", false],
    ["fevereiro de ano bissexto (29)", "2028-02-29T08:00:00", "2028-02-01", true],
    ["fevereiro comum: 1º de março já é depois", "2027-03-01T08:00:00", "2027-02-01", false],
    ["sem data de criação: vale a leitura", null, "2026-08-01", true],
  ])("%s", (_name, createdAt, monthStart, expected) => {
    expect(existedInMonth(createdAt, monthStart)).toBe(expected);
  });
});
