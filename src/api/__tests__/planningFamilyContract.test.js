/**
 * `planning_family.example.json` é cópia byte a byte de `fincla-api/docs/contracts/planning_family.example.json`.
 * Aqui: o `future_commitments.by_invoice` (BE-3) que o exemplo da família de planejamento traz tem a mesma forma do
 * exemplo do endpoint do cartão, e fecha ao centavo (as partes somam `projected_total`).
 */
import { describe, expect, it } from "vitest";
import planning from "../__fixtures__/planning_family.example.json";
import cardExample from "../__fixtures__/card_future_commitments.example.json";
import { toCents } from "../../ui/features/cards/model/format.js";
import { forecastParts } from "../../ui/features/cards/model/commitments.js";

const entries = planning.future_commitments.by_invoice;

describe("planning_family: future_commitments.by_invoice", () => {
  it("vem, tem a forma do exemplo do cartão e mantém a ordem do servidor", () => {
    expect(entries.length).toBeGreaterThan(0);
    const keys = Object.keys(cardExample.by_invoice[0]).filter((k) => k !== "installments").sort();
    for (const e of entries) expect(Object.keys(e).filter((k) => k !== "installments").sort()).toEqual(keys);
    const order = entries.map((e) => e.invoice.year * 100 + e.invoice.month);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("o exemplo traz set/26 aberta (R$ 750,00) e out/26 prevista (R$ 500,00); as partes fecham o total ao centavo", () => {
    expect(entries.map((e) => [e.invoice.year, e.invoice.month, e.status, toCents(e.projected_total)])).toEqual([[2026, 9, "open", 75000], [2026, 10, "forecast", 50000]]);
    for (const e of entries) expect(forecastParts(e).consistent).toBe(true);
  });
});
