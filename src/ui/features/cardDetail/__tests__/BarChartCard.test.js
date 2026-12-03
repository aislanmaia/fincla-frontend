import { describe, expect, it } from "vitest";

import { toInvoice } from "../../cards/model/invoiceStatus.js";
import { evolutionBars, weekBars } from "../BarChartCard.jsx";

const money = (amount) => ({ amount: Number(amount).toFixed(2), currency: "BRL" });
const TODAY = "2026-11-27";
const hist = (month, total, status = "paid", extra = {}) => ({
  ...toInvoice({ year: 2026, month, status, closing_date: `2026-${String(month).padStart(2, "0")}-30`, due_date: `2026-${String(month + 1).padStart(2, "0")}-07`, total_amount: money(total), items_count: 4, ...extra }, "BRL", { today: TODAY }),
  invoiceId: 100 + month,
});

describe("evolutionBars (FA.44): últimas 6 + a próxima prevista", () => {
  const invoices = [hist(6, 1210), hist(7, 1398), hist(8, 1502), hist(9, 1300), hist(10, 1164.3), hist(11, 1638.25, "open")];
  const byInvoice = [{ invoice: { year: 2026, month: 12 }, status: "forecast", projected_total: money(1201.17), posted_amount: money(764.07) }];

  it("rótulos e tons: paga mais recente 'out · paga' (mid), antigas 'jun' (light), atual 'nov · aberta' (strong), prevista 'dez · prevista' (faint)", () => {
    const bars = evolutionBars({ invoices, byInvoice, selected: { year: 2026, month: 11 } });
    expect(bars.map((b) => b.label)).toEqual(["jun", "jul", "ago", "set", "out · paga", "nov · aberta", "dez · prevista"]);
    expect(bars.map((b) => b.tone)).toEqual(["light", "light", "light", "light", "mid", "strong", "faint"]);
    expect(bars[6].cents).toBe(120117);
    expect(bars.filter((b) => b.selected).map((b) => b.label)).toEqual(["nov · aberta"]);
  });

  it("a prevista abre a própria fatura prevista, não a aberta", () => {
    const bars = evolutionBars({ invoices, byInvoice, selected: { year: 2026, month: 11 } });
    expect(bars.at(-1).target).toEqual({ year: 2026, month: 12 });
    expect(bars.at(-2).target).toEqual({ year: 2026, month: 11 });
  });

  it("by_invoice falhou: sem a barra prevista; total ausente fica null e nunca vira barra de R$ 0,00", () => {
    const bars = evolutionBars({ invoices: [...invoices.slice(0, 5), hist(11, 0, "open", { total_amount: null })], byInvoice: null, selected: { year: 2026, month: 11 } });
    expect(bars).toHaveLength(6);
    expect(bars.at(-1).cents).toBeNull();
    expect(bars.at(-1).heightPct).toBe(0);
  });

  it("altura proporcional ao maior valor", () => {
    const bars = evolutionBars({ invoices, byInvoice, selected: { year: 2026, month: 11 } });
    expect(bars.find((b) => b.label === "nov · aberta").heightPct).toBe(100);
    expect(bars[0].heightPct).toBeCloseTo((1210 / 1638.25) * 100, 3);
  });
});

describe("weekBars (FA.35, N31): saídas por semana do ciclo, sem parcelas", () => {
  it("monta as semanas ISO cortadas nas pontas do ciclo e leva a semana ao Extrato (início e fim)", () => {
    const byWeek = [{ week_start: "2026-11-02", amount: money(640.68) }, { week_start: "2026-11-16", amount: money(133.94) }, { week_start: "2026-11-23", amount: money(71.82) }];
    const model = weekBars({ cycleStart: "2026-10-31", cycleEnd: "2026-11-30", today: "2026-11-27", byWeek, currency: "BRL" });
    expect(model.weeks.map((w) => w.rangeLabel)).toEqual(["31/10–01/11", "02–08/11", "09–15/11", "16–22/11", "23–29/11", "30/11"]);
    expect(model.weeks[1]).toMatchObject({ start: "2026-11-02", end: "2026-11-08", valueText: "R$ 640,68" });
    expect(model.weeks[2].valueText).toBe("R$ 0,00");
    expect(model.weeks[4].inProgress).toBe(true);
  });

  it("sem by_week (ainda não chegou) devolve null; lista vazia é 'Nenhuma compra no ciclo.'", () => {
    expect(weekBars({ cycleStart: "2026-10-31", cycleEnd: "2026-11-30", today: "2026-11-27", byWeek: null, currency: "BRL" })).toBeNull();
    expect(weekBars({ cycleStart: "2026-10-31", cycleEnd: "2026-11-30", today: "2026-11-27", byWeek: [], currency: "BRL" }).emptyText).toBe("Nenhuma compra no ciclo.");
  });
});
