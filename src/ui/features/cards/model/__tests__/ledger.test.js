import { describe, it, expect } from "vitest";
import {
  cycleWeeks, installmentGroup, groupByDay, rowStatus, searchScope, rowInvoiceLabel, toggleFilter, clearFilters,
  activeFilterCount, filterSummary, cardModes, filterNotice,
} from "../ledger.js";

const week = (week_start, amount) => ({ week_start, amount });
const cycle = { cycleStart: "2026-10-31", cycleEnd: "2026-11-30", today: "2026-11-27", currency: "BRL" };

describe("N31 saídas por semana", () => {
  const byWeek = [week("2026-10-26", "100.00"), week("2026-11-02", "200.50"), week("2026-11-16", "50.00"), week("2026-11-23", "300.00")];
  const r = cycleWeeks({ ...cycle, byWeek });
  it("ISO weeks (Mon-Sun) cut at the ends of the cycle; the week of today is 'em curso'", () => {
    expect(r.weeks.map((w) => w.label)).toEqual(["31/10–01/11", "02–08/11", "09–15/11", "16–22/11", "em curso 23–29/11", "30/11"]);
    expect(r.weeks.map((w) => w.inProgress)).toEqual([false, false, false, false, true, false]);
  });
  it("a week of the cycle without purchase is a known R$ 0,00 with an empty bar", () => {
    const w = r.weeks[2];
    expect(w).toMatchObject({ cents: 0, valueText: "R$ 0,00", heightPct: 0 });
  });
  it("values by week, bar = value / max", () => {
    expect(r.weeks.map((w) => w.cents)).toEqual([10000, 20050, 0, 5000, 30000, 0]);
    expect(r.weeks[4].heightPct).toBe(100);
    expect(r.weeks[1].heightPct).toBeCloseTo((200.5 / 300) * 100, 6);
  });
  it("several invoices: no weeks; not loaded: null; empty list: T152", () => {
    expect(cycleWeeks({ ...cycle, byWeek, invoiceCount: 2 })).toBeNull();
    expect(cycleWeeks({ ...cycle, byWeek: null })).toBeNull();
    expect(cycleWeeks({ ...cycle, byWeek: [] })).toMatchObject({ empty: true, emptyText: "Nenhuma compra no ciclo.", weeks: [] });
  });
  it("a cycle starting on a Monday and ending on a Sunday has whole weeks", () => {
    const r2 = cycleWeeks({ cycleStart: "2026-11-02", cycleEnd: "2026-11-15", today: "2026-12-01", currency: "BRL", byWeek: [week("2026-11-02", "1.00")] });
    expect(r2.weeks.map((w) => w.label)).toEqual(["02–08/11", "09–15/11"]);
    expect(r2.weeks.some((w) => w.inProgress)).toBe(false);
  });
  it("across the year turn", () => {
    const r3 = cycleWeeks({ cycleStart: "2026-12-28", cycleEnd: "2027-01-10", today: "2026-12-30", currency: "BRL", byWeek: [week("2026-12-28", "1.00")] });
    expect(r3.weeks[0].label).toBe("em curso 28/12–03/01");
  });
});

describe("N32 grupo 'Parcelas desta fatura'", () => {
  const rows = [
    { description: "Notebook", date: "2026-11-05", amount: "489.90", currency: "BRL", total_installments: 10 },
    { description: "Mercado", date: "2026-11-05", amount: "50.00", currency: "BRL", total_installments: 1 },
    { description: "Geladeira", date: "2026-11-03", amount: "274.17", currency: "BRL", total_installments: 12 },
  ];
  it("massa: 2 itens · R$ 764,07, before the purchases", () => {
    const g = installmentGroup({ rows, invoiceCount: 1, searching: false });
    expect(g.label).toBe("Parcelas desta fatura · 2 itens · R$ 764,07");
    expect(g.installments.map((r) => r.description)).toEqual(["Notebook", "Geladeira"]);
    expect(g.rest.map((r) => r.description)).toEqual(["Mercado"]);
  });
  it("1 item", () => {
    expect(installmentGroup({ rows: rows.slice(0, 2), invoiceCount: 1, searching: false }).label).toBe("Parcelas desta fatura · 1 item · R$ 489,90");
  });
  it("vanishes with several invoices, with a search, or with no installment", () => {
    expect(installmentGroup({ rows, invoiceCount: 2, searching: false })).toBeNull();
    expect(installmentGroup({ rows, invoiceCount: 1, searching: true })).toBeNull();
    expect(installmentGroup({ rows: [rows[1]], invoiceCount: 1, searching: false })).toBeNull();
  });
  it("purchases grouped by day, first-seen order", () => {
    expect(groupByDay(rows).map((g) => [g.date, g.rows.length])).toEqual([["2026-11-05", 2], ["2026-11-03", 1]]);
  });
});

describe("N33 status", () => {
  const base = { type: "expense", value: 100, refunds_summary: null };
  it("empty by default (never 'A pagar' / 'Paga')", () => {
    expect(rowStatus(base)).toBe("");
    expect(rowStatus({ ...base, refunds_summary: { count: 0, total_value: 0 } })).toBe("");
  });
  it("Estornada, Estorno parcial, Estorno, Movida para", () => {
    expect(rowStatus({ ...base, refunds_summary: { count: 1, total_value: 100 } })).toBe("Estornada");
    expect(rowStatus({ ...base, refunds_summary: { count: 1, total_value: 40 } })).toBe("Estorno parcial");
    expect(rowStatus({ ...base, refunds_summary: { count: 1, total_value: null } })).toBe("");
    expect(rowStatus({ ...base, refunds_summary: { count: 1, total_value: null }, movedToMonth: 12 })).toBe("Movida para dezembro");
    expect(rowStatus({ ...base, type: "refund" })).toBe("Estorno");
    expect(rowStatus({ ...base, movedToMonth: 12 })).toBe("Movida para dezembro");
  });
});

describe("N34 busca em todas as faturas", () => {
  it("with text: ignores the invoice, chip muted, each row says its invoice", () => {
    expect(searchScope({ text: "Drogasil", invoiceId: 7 })).toEqual({ description: "Drogasil", invoiceId: null, chipMuted: true, invoicePerRow: true });
  });
  it("blank text is no search", () => {
    expect(searchScope({ text: "   ", invoiceId: 7 })).toEqual({ description: null, invoiceId: 7, chipMuted: false, invoicePerRow: false });
  });
  it("opened from 'Mudou': restricted to the origin invoice", () => {
    expect(searchScope({ text: "Netflix", invoiceId: 7, restrictToInvoice: true })).toEqual({ description: "Netflix", invoiceId: 7, chipMuted: false, invoicePerRow: false });
  });
  it("row invoice label", () => {
    expect(rowInvoiceLabel({ invoice: { id: 1, year: 2026, month: 11 } })).toBe("Fatura de novembro");
    expect(rowInvoiceLabel({ invoice: null })).toBeNull();
  });
});

describe("N35 clicar filtra", () => {
  const none = { invoiceId: 7, categoryId: null, weekStart: null, last: null };
  it("click adds, click again removes; category and week add up", () => {
    const a = toggleFilter(none, { type: "category", value: "c1" });
    expect(a).toMatchObject({ categoryId: "c1", last: "category" });
    const b = toggleFilter(a, { type: "week", value: "2026-11-23" });
    expect(b).toMatchObject({ categoryId: "c1", weekStart: "2026-11-23", last: "week" });
    expect(activeFilterCount(b)).toBe(2);
    expect(toggleFilter(b, { type: "category", value: "c1" })).toMatchObject({ categoryId: null, weekStart: "2026-11-23" });
    expect(toggleFilter(a, { type: "category", value: "c1" })).toMatchObject({ categoryId: null, last: null });
  });
  it("another category replaces the category", () => {
    expect(toggleFilter(toggleFilter(none, { type: "category", value: "c1" }), { type: "category", value: "c2" }).categoryId).toBe("c2");
  });
  it("'Limpar N' clears the filters and keeps the invoice", () => {
    const f = { invoiceId: 7, categoryId: "c1", weekStart: "2026-11-23", last: "week" };
    expect(activeFilterCount(f)).toBe(2);
    expect(clearFilters(f)).toEqual({ invoiceId: 7, categoryId: null, weekStart: null, last: null });
  });
  it("summary line", () => {
    expect(filterSummary({ count: 4, shownCents: 50915, totalCents: 163825, currency: "BRL" })).toBe("4 lançamentos · R$ 509,15 de R$ 1.638,25");
    expect(filterSummary({ count: 1, shownCents: 100, totalCents: 200, currency: "BRL" })).toBe("1 lançamento · R$ 1,00 de R$ 2,00");
    expect(filterSummary({ count: 4, shownCents: null, totalCents: 163825, currency: "BRL" })).toBe("4 lançamentos · — de R$ 1.638,25");
  });
  it("card modes: the clicked card keeps its options, the other shows the cut", () => {
    expect(cardModes({ last: "category" })).toEqual({ categories: "options", weeks: "recorte" });
    expect(cardModes({ last: "week" })).toEqual({ categories: "recorte", weeks: "options" });
    expect(cardModes({ last: null })).toEqual({ categories: "options", weeks: "options" });
  });
  it("mobile notice", () => {
    expect(filterNotice({ categoryName: "Alimentação" })).toBe("Mostrando só Alimentação");
    expect(filterNotice({ weekLabel: "23–29/11" })).toBe("Mostrando só a semana 23–29/11");
  });
});

describe("moedas diferentes (nada some, nada soma)", () => {
  it("by_week with two currencies in the same week: the card currency shows, the other never overwrites it", () => {
    const w = (amount, currency) => ({ week_start: "2026-11-02", amount: { amount, currency } });
    for (const byWeek of [[w("10", "BRL"), w("5", "USD")], [w("5", "USD"), w("10", "BRL")]]) {
      const r = cycleWeeks({ cycleStart: "2026-11-02", cycleEnd: "2026-11-08", today: "2026-11-05", currency: "BRL", byWeek });
      expect(r.weeks.map((x) => [x.cents, x.valueText])).toEqual([[1000, "R$ 10,00"]]);
    }
  });
  it("without the card currency each Money keeps its own (nothing zeroes out)", () => {
    const r = cycleWeeks({ cycleStart: "2026-11-02", cycleEnd: "2026-11-08", today: "2026-11-05", byWeek: [{ week_start: "2026-11-02", amount: { amount: "10", currency: "BRL" } }] });
    expect(r.weeks.map((x) => [x.cents, x.valueText])).toEqual([[1000, "R$ 10,00"]]);
  });
  it("the installment group never adds two currencies", () => {
    const rows = [{ total_installments: 3, amount: "10.00", currency: "BRL" }, { total_installments: 2, amount: "5.00", currency: "USD" }];
    expect(installmentGroup({ rows, invoiceCount: 1, searching: false }).label).toBe("Parcelas desta fatura · 2 itens · R$ 10,00 + US$ 5,00");
  });
});
