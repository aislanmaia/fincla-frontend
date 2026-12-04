import { describe, expect, it } from "vitest";

import { toInvoice } from "../../cards/model/invoiceStatus.js";
import { cycleTimeline } from "../CycleTimeline.jsx";

const money = (amount) => ({ amount: Number(amount).toFixed(2), currency: "BRL" });
const PACE = { cycleStart: "2026-10-31", cycleEnd: "2026-11-30" };
const make = (raw, today) => toInvoice({ year: 2026, month: 11, status: "open", total_amount: money(1638.25), items_count: 9, ...raw }, "BRL", { today });
const byId = (model) => Object.fromEntries(model.markers.map((m) => [m.id, m]));

describe("cycleTimeline (FA.10, N17): 3 marcos, sem 'Paga'", () => {
  it("aberta a 3 dias do fechamento: Ciclo 90%, Fecha 'em 3 dias' vazia, Vence sem texto", () => {
    const today = "2026-11-27";
    const m = byId(cycleTimeline({ invoice: make({ closing_date: "2026-11-30", due_date: "2026-12-07" }, today), pace: PACE, today }));
    expect(m.cycle).toMatchObject({ title: "Ciclo 31/10–30/11", sub: "hoje · dia 28 de 31", fill: 90 });
    expect(m.close).toMatchObject({ title: "Fecha 30/11", sub: "em 3 dias", fill: 0 });
    expect(m.due).toMatchObject({ title: "Vence 07/12", sub: null, fill: 0 });
    expect([m.cycle.strong, m.close.strong, m.due.strong]).toEqual([true, true, false]);
  });

  it("fechada: Ciclo e Fecha cheias ('fechou'); Vence parcial desde o fechamento, com 'em N dias'", () => {
    const today = "2026-11-27";
    const m = byId(cycleTimeline({ invoice: make({ closing_date: "2026-11-25", due_date: "2026-12-02" }, today), pace: { cycleStart: "2026-10-26", cycleEnd: "2026-11-24" }, today }));
    expect(m.cycle.fill).toBe(100);
    expect(m.close).toMatchObject({ sub: "fechou", fill: 100 });
    expect(m.due).toMatchObject({ title: "Vence 02/12", sub: "em 5 dias", fill: 29, strong: true });
  });

  it("vencida: Vence cheia e 'venceu há N dias' (N do backend)", () => {
    const today = "2026-11-27";
    const m = byId(cycleTimeline({ invoice: make({ closing_date: "2026-11-10", due_date: "2026-11-17", is_overdue: true, days_overdue: 10 }, today), pace: { cycleStart: "2026-10-11", cycleEnd: "2026-11-09" }, today }));
    expect(m.due).toMatchObject({ sub: "venceu há 10 dias", fill: 100 });
  });

  it("no dia do fechamento a fatura já está fechada (a compra de hoje vai para a seguinte) e diz 'fechou'", () => {
    const today = "2026-11-30";
    const m = byId(cycleTimeline({ invoice: make({ closing_date: "2026-11-30", due_date: "2026-12-07" }, today), pace: PACE, today }));
    expect(m.close.sub).toBe("fechou");
  });

  it("sem spending_pace some só o marco 'Ciclo' (marcos por closing_date/due_date, D33)", () => {
    const today = "2026-11-27";
    const model = cycleTimeline({ invoice: make({ closing_date: "2026-11-30", due_date: "2026-12-07" }, today), pace: null, today });
    expect(model.markers.map((x) => x.id)).toEqual(["close", "due"]);
  });

  it("paga não tem linha do ciclo: devolve a frase 'Paga em DD/MM · R$ X' (FA.07)", () => {
    const today = "2026-11-27";
    const model = cycleTimeline({ invoice: make({ status: "paid", paid_date: "2026-11-07", total_amount: money(1164.3), closing_date: "2026-10-30", due_date: "2026-11-07" }, today), pace: PACE, today });
    expect(model.paid).toBe(true);
    expect(model.paidLine).toBe("Paga em 07/11 · R$ 1.164,30");
    expect(model.markers).toEqual([]);
  });
});
