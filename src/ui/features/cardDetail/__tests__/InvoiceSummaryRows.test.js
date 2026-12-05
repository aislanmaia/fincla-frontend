import { describe, expect, it } from "vitest";

import { limitMetric } from "../LimitBar.jsx";
import { summaryThemes } from "../InvoiceSummaryRows.jsx";
import { cardWire, invoiceWire, money } from "./cardDetailFixture.js";

const TODAY = "2026-11-27";
const invoices = [[6, 1210], [7, 1398], [8, 1502], [9, 1300], [10, 1164.3], [11, 1638.25]].map(([month, v]) => ({ year: 2026, month, totalCents: Math.round(v * 100) }));
const limit = limitMetric({ card: cardWire(), openCents: 163825, overdueCents: [], futureCents: 562262, openIsSelected: true, oldestClosed: null });
const changes = (items) => ({ previous_available: true, previous_month: "2026-10", categories: [], items, one_off: null });
const item = (change_type, change_amount = null) => ({ change_type, change_amount: change_amount == null ? null : money(change_amount) });
const wire = (o = {}) => invoiceWire({ changes: changes([item("new"), item("new"), item("removed"), item("changed_value", 12)]), ...o });
const build = (raw, extra = {}) => summaryThemes({ raw, invoices, selected: { year: 2026, month: 11 }, prevName: "outubro", limit, budgetCount: 0, today: TODAY, closed: false, currency: "BRL", color: "#7C3AED", ...extra });
const text = (v) => String(v).replace(/ /g, " ");

describe("summaryThemes (N64): os 6 temas e as fontes dos números", () => {
  it("Principal nov: ordem fixa e os valores da massa da SPEC", () => {
    const t = build(wire());
    expect(t.map((x) => x.id)).toEqual(["comparison", "limit", "pace", "changes", "categories", "installments"]);
    expect(t.map((x) => text(x.value))).toEqual(["+40,7%", "91%", "+R$ 473,95", "4", "R$ 509,15", "R$ 764,07"]);
  });

  it("metas: vs mês anterior + média, livre, a mais, contagens, maior categoria, parcelas", () => {
    const t = build(wire());
    expect(t.map((x) => text(x.meta))).toEqual([
      "vs outubro · 23,6% acima da média",
      "livre: R$ 739,13 de R$ 8.000,00",
      "R$ 473,95 a mais que outubro",
      "2 novas · 1 saiu · 1 subiu",
      "maior: Alimentação · sem orçamento",
      "2 parcelas · nenhum estorno",
    ]);
  });

  it("mini gráficos: 6 barras na Comparação (a escolhida por último, altura ÷ máximo), 6 no Ritmo, barras de proporção no resto", () => {
    const t = build(wire());
    const cmp = t[0].mini;
    expect(cmp.kind).toBe("bars");
    expect(cmp.bars).toHaveLength(6);
    expect(cmp.bars[5]).toMatchObject({ heightPct: 100, last: true });
    expect(cmp.bars[0].heightPct).toBe(Math.round((1210 / 1638.25) * 100));
    expect(t[1].mini).toMatchObject({ kind: "bar", parts: [{ percent: 91 }] });
    expect(t[2].mini.bars).toHaveLength(4);
    expect(t[2].mini.lastTone).toBe("up");
    expect(t[3].mini).toBeNull();
    expect(t[4].mini.parts.length).toBeGreaterThan(1);
    expect(t[5].mini.parts).toEqual([{ percent: 47, color: "#7C3AED" }]);
  });

  it("dado ausente vira '—' e some o mini (nunca 0)", () => {
    const t = build(wire({ month_over_month_change: null, spending_pace: { cycle_start: "2026-10-31", cycle_end: "2026-11-30", current: [], previous: null }, commitments_summary: null, category_breakdown: [] }));
    expect(t[0]).toMatchObject({ value: "—", mini: null });
    expect(t[2]).toMatchObject({ value: "—", mini: null, meta: "sem outubro para comparar" });
    expect(t[4]).toMatchObject({ value: "—", mini: null });
    expect(t[5]).toMatchObject({ value: "—", mini: null });
    expect(t.map((x) => x.value).join("")).not.toMatch(/R\$ 0,00|^0$/);
  });

  it("sem orçamento carregado a meta só diz a maior; com orçamentos, quantas", () => {
    expect(text(build(wire(), { budgetCount: null })[4].meta)).toBe("maior: Alimentação");
    expect(text(build(wire(), { budgetCount: 2 })[4].meta)).toBe("maior: Alimentação · 2 com orçamento");
  });

  it("estornos entram na meta; previous_available=false deixa 'O que mudou' em '—'", () => {
    const t = build(wire({ commitments_summary: { ...wire().commitments_summary, refunds_count: 2, refunds_total: money(30) }, changes: { ...changes([]), previous_available: false } }));
    expect(text(t[5].meta)).toBe("2 parcelas · 2 estornos · R$ 30,00");
    expect(t[3]).toMatchObject({ value: "—", meta: "sem outubro para comparar" });
  });

  it("O que mudou conta tudo o que a folha lista: categorias + séries + compras do ciclo (massa de dezembro)", () => {
    const t = build(invoiceWire());
    expect(t[3]).toMatchObject({ id: "changes", value: "4" });
    expect(text(t[3].meta)).toBe("3 categorias · compras do ciclo");
    const mixed = build(wire({ changes: { ...wire().changes, categories: invoiceWire().changes.categories } }));
    expect(mixed[3].value).toBe("7");
    expect(text(mixed[3].meta)).toBe("2 novas · 1 saiu · 1 subiu · 3 categorias");
  });

  it("Comparação com a fatura escolhida set/26: 4 barras (jun a set), set por último", () => {
    const t = build(wire(), { selected: { year: 2026, month: 9 } });
    expect(t[0].mini.bars).toHaveLength(4);
    expect(t[0].mini.bars[3]).toMatchObject({ last: true, heightPct: Math.round((1300 / 1502) * 100) });
    expect(t[0].mini.bars[2].heightPct).toBe(100);
  });

  it("Ritmo: com as parcelas da fatura anterior (histórico) as duas séries ficam na mesma base e continua +R$ 473,95", () => {
    const history = [{ year: 2026, month: 10, installments_amount: money(764.07) }];
    const t = build(wire(), { history });
    expect(text(t[2].value)).toBe("+R$ 473,95");
    expect(text(build(wire(), { history: [{ year: 2026, month: 10, installments_amount: null }] })[2].value)).toBe("+R$ 473,95"); // desconhecidas: cru
  });

  it("Ritmo vem do spending_pace, não de (total − anterior): valor e meta a mais/a menos", () => {
    const pt = (day, date, c) => ({ day, date, cumulative: money(c) });
    const noInst = { ...invoiceWire().commitments_summary, installments_total: money(0) }; // these series are complete: nothing to add
    const more = build(wire({ commitments_summary: noInst, spending_pace: { cycle_start: "2026-10-31", cycle_end: "2026-11-30", current: [pt(1, "2026-10-31", 100), pt(28, "2026-11-27", 2000)], previous: { cycle_start: "2026-10-01", cycle_end: "2026-10-30", points: [pt(1, "2026-10-01", 100), pt(28, "2026-10-28", 1000)] } } }));
    expect(text(more[2].value)).toBe("+R$ 1.000,00");
    expect(text(more[2].meta)).toBe("R$ 1.000,00 a mais que outubro");
    const less = build(wire({ commitments_summary: noInst, spending_pace: { cycle_start: "2026-10-31", cycle_end: "2026-11-30", current: [pt(1, "2026-10-31", 100), pt(28, "2026-11-27", 500)], previous: { cycle_start: "2026-10-01", cycle_end: "2026-10-30", points: [pt(1, "2026-10-01", 100), pt(28, "2026-10-28", 1000)] } } }));
    expect(text(less[2].value)).toBe("−R$ 500,00");
    expect(text(less[2].meta)).toBe("R$ 500,00 a menos que outubro");
    expect(less[2].mini.lastTone).toBe("down");
  });

  it("variação zero é '0,0%' sem sinal e neutra; arredonda para zero também", () => {
    expect(build(wire({ month_over_month_change: 0 }))[0]).toMatchObject({ value: "0,0%", tone: "plain" });
    expect(build(wire({ month_over_month_change: -0.04 }))[0].value).toBe("0,0%");
  });

  it("O que mudou sem dado: valor '—' e meta sem 'nada mudou' (ausência não vira fato)", () => {
    const t = build(wire({ changes: null }));
    expect(t[3]).toMatchObject({ value: "—", meta: "—" });
    expect(JSON.stringify(t[3])).not.toContain("nada mudou");
  });

  it("fatura sem lançamento: só Comparação e Limite", () => {
    expect(build(wire({ items_count: 0 })).map((x) => x.id)).toEqual(["comparison", "limit"]);
  });

  it("limite: sem limite = '—' e 'Limite não informado'; estourado = 'conferir' em âmbar, barra cheia", () => {
    const semLimite = limitMetric({ card: cardWire({ credit_limit: null }), openCents: 1, overdueCents: [], futureCents: null, openIsSelected: true, oldestClosed: null });
    expect(build(wire(), { limit: semLimite })[1]).toMatchObject({ value: "—", meta: "Limite não informado", mini: null });
    const estourado = limitMetric({ card: cardWire({ used_limit: money(9000) }), openCents: 1, overdueCents: [], futureCents: null, openIsSelected: true, oldestClosed: null });
    expect(build(wire(), { limit: estourado })[1]).toMatchObject({ value: "conferir", tone: "conferir", mini: { parts: [{ percent: 100 }] } });
  });

  it("Comparação caiu: sinal − e tom 'down'; ritmo a menos", () => {
    const t = build(wire({ month_over_month_change: -21, six_month_average_change: -12.2 }));
    expect(t[0]).toMatchObject({ value: "−21,0%", tone: "down" });
    expect(text(t[0].meta)).toBe("vs outubro · 12,2% abaixo da média");
  });
});
