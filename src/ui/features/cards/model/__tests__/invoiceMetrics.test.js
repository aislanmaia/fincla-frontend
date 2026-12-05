import { describe, it, expect } from "vitest";
import {
  comparison, sixMonthAverage, categoryList, categoryPill, invoiceHeader, mobileSummary,
} from "../invoiceMetrics.js";
import { limitState } from "../limit.js";

describe("N22 comparação com a anterior", () => {
  const base = { totalCents: 163825, previousCents: 116430, changePct: 40.7, year: 2026, month: 11, currency: "BRL" };
  it("massa: +R$ 473,95 (+40,7%)", () => {
    const c = comparison(base);
    expect(c).toMatchObject({
      direction: "up", deltaCents: 47395,
      text: "↑ R$ 473,95 (+40,7%) vs outubro · R$ 1.164,30",
      insideValue: "+R$ 473,95", insideMeta: "+40,7% · outubro fechou em R$ 1.164,30",
    });
  });
  it("the delta is computed in cents, the % comes from the BE", () => {
    expect(comparison({ ...base, changePct: 41.2 }).text).toContain("(+41,2%)");
  });
  it("no previous: the line goes away", () => {
    expect(comparison({ ...base, previousCents: null })).toBeNull();
    expect(comparison({ ...base, totalCents: null })).toBeNull();
  });
  it("previous 0: only the delta, no percentage", () => {
    const c = comparison({ ...base, previousCents: 0, changePct: null });
    expect(c.text).toBe("↑ R$ 1.638,25 vs outubro · R$ 0,00");
    expect(c.insideMeta).toBe("outubro fechou em R$ 0,00");
  });
  it("down: arrow down, negative percentage", () => {
    const c = comparison({ ...base, totalCents: 100000, previousCents: 112040, changePct: -10.7 });
    expect(c).toMatchObject({ direction: "down", deltaCents: -12040, text: "↓ R$ 120,40 (−10,7%) vs outubro · R$ 1.120,40", insideValue: "−R$ 120,40" });
  });
  it("January looks back to December", () => {
    expect(comparison({ ...base, year: 2027, month: 1 }).text).toContain("vs dezembro");
  });
  it("same total: 'Igual a {mês}', no arrow, neutral", () => {
    expect(comparison({ ...base, totalCents: 116430, changePct: 0 })).toMatchObject({
      direction: "flat", deltaCents: 0, tone: "neutral", text: "Igual a outubro · R$ 1.164,30", insideValue: "R$ 0,00",
    });
    expect(comparison(base).tone).toBe("up");
    expect(comparison({ ...base, totalCents: 100000, previousCents: 112040, changePct: -10.7 }).tone).toBe("down");
  });
});

describe("N23 média de 6 meses", () => {
  const base = { totalCents: 163825, averageCents: 132585, count: 6, currency: "BRL" };
  it("massa: +R$ 312,40 · 23,6% acima", () => {
    expect(sixMonthAverage(base)).toMatchObject({ value: "+R$ 312,40", meta: "média R$ 1.325,85 · 23,6% acima", direction: "above", deltaCents: 31240 });
  });
  it("below the average is good", () => {
    expect(sixMonthAverage({ ...base, totalCents: 100000 })).toMatchObject({ value: "−R$ 325,85", meta: "média R$ 1.325,85 · 24,6% abaixo · Bom", direction: "below" });
  });
  it("no average or fewer than 2 invoices: a dash", () => {
    expect(sixMonthAverage({ ...base, averageCents: null })).toBeNull();
    expect(sixMonthAverage({ ...base, count: 1 })).toBeNull();
    expect(sixMonthAverage({ ...base, count: 0 })).toBeNull();
    expect(sixMonthAverage({ ...base, count: undefined })).toBeNull();
    expect(sixMonthAverage({ ...base, totalCents: null })).toBeNull();
  });
  it("fewer than 6: says how many invoices make the average (T163)", () => {
    expect(sixMonthAverage({ ...base, count: 4 }).meta).toBe("média de 4 faturas R$ 1.325,85 · 23,6% acima");
    expect(sixMonthAverage({ ...base, count: 2 }).meta).toContain("média de 2 faturas");
  });
  it("a zero average has no percentage", () => {
    expect(sixMonthAverage({ ...base, averageCents: 0 }).meta).toBe("média R$ 0,00");
  });
});

describe("N24 categorias", () => {
  const cat = (name, total, percentage, color = "#111111", id = name) => ({ category_id: id, category_name: name, total, percentage, category_color: color });
  const breakdown = [cat("Moradia", 274.17, 17.04), cat("Alimentação", 509.15, 31.1), cat("Compras pessoais", 489.9, 29.9), cat("Educação", 100, 6.1)];
  it("by total desc, rounded percent, top 3 on the home", () => {
    const top = categoryList(breakdown, { limit: 3 });
    expect(top.map((c) => [c.name, c.totalCents, c.percent])).toEqual([["Alimentação", 50915, 31], ["Compras pessoais", 48990, 30], ["Moradia", 27417, 17]]);
    expect(categoryList(breakdown)).toHaveLength(4);
  });
  it("a tie goes alphabetical", () => {
    expect(categoryList([cat("Zeta", 10, 50), cat("Alfa", 10, 50)]).map((c) => c.name)).toEqual(["Alfa", "Zeta"]);
  });
  it("unknown total goes last and stays null", () => {
    const l = categoryList([cat("A", null, null), cat("B", 5, 10)]);
    expect(l.map((c) => c.name)).toEqual(["B", "A"]);
    expect(l[1].totalCents).toBeNull();
    expect(l[1].percent).toBeNull();
  });
  it("empty or missing", () => {
    expect(categoryList([])).toEqual([]);
    expect(categoryList(null)).toEqual([]);
  });
});

describe("N25 pílula da categoria", () => {
  it("the category's own color, whole name in the title, max 160", () => {
    expect(categoryPill({ category_name: "Educação e cursos profissionais", category_color: "#2563EB" })).toEqual({
      label: "Educação e cursos profissionais", title: "Educação e cursos profissionais", base: "#2563EB", neutral: false, maxWidth: 160,
    });
  });
  it("no color is the neutral token, never a color by position", () => {
    expect(categoryPill({ category_name: "X", category_color: null })).toMatchObject({ base: "#6B7280", neutral: true });
    expect(categoryPill({ category_name: "X" }).base).toBe("#6B7280");
  });
});

describe("N30 cabeçalho da fatura", () => {
  const items = [
    ...Array.from({ length: 2 }, () => ({ modality: "installment", total_installments: 10 })),
    ...Array.from({ length: 7 }, () => ({ modality: "cash", total_installments: 1 })),
  ];
  const args = { year: 2026, month: 11, cycle: { start: "2026-10-31", end: "2026-11-30" }, dueDate: "2026-12-07", items, topCategory: { name: "Alimentação", totalCents: 50915 }, currency: "BRL" };
  it("massa", () => {
    const h = invoiceHeader(args);
    expect(h.title).toBe("Fatura de novembro · 31/10 a 30/11 · vence 07/12");
    expect(h.summary).toBe("9 lançamentos · 2 parcelas e 7 compras do ciclo · maior categoria: Alimentação (R$ 509,15)");
  });
  it("plural rules", () => {
    const h = invoiceHeader({ ...args, items: [{ modality: "installment", total_installments: 2 }, { modality: "cash", total_installments: 1 }] });
    expect(h.summary).toBe("2 lançamentos · 1 parcela e 1 compra do ciclo · maior categoria: Alimentação (R$ 509,15)");
    expect(invoiceHeader({ ...args, items: [{ modality: "cash", total_installments: 1 }] }).summary.startsWith("1 lançamento · 0 parcelas e 1 compra")).toBe(true);
  });
  it("refunds are not purchases: counted apart", () => {
    const h = invoiceHeader({ ...args, items: [...items, { modality: "refund", total_installments: 1 }] });
    expect(h.summary.startsWith("9 lançamentos · 2 parcelas e 7 compras")).toBe(true);
    expect(h.refundsCount).toBe(1);
  });
  it("without the cycle or the top category the parts go away", () => {
    expect(invoiceHeader({ ...args, cycle: null }).title).toBe("Fatura de novembro · vence 07/12");
    expect(invoiceHeader({ ...args, topCategory: null }).summary).toBe("9 lançamentos · 2 parcelas e 7 compras do ciclo");
  });
});

// ---- N64: resumo no celular -------------------------------------------------------------------------------------------
const daily = (n, f) => Array.from({ length: n }, (_, i) => ({ day: i + 1, date: `2026-11-${String(i + 1).padStart(2, "0")}`, cumulative: f(i + 1) }));
const massa = () => ({
  month: "2026-11", status: "open", total_amount: 1638.25, previous_month_total: 1164.3, month_over_month_change: 40.7, items_count: 9,
  six_month_average: 1325.85, six_month_average_invoices_count: 6,
  category_breakdown: [
    { category_id: "a", category_name: "Alimentação", category_color: "#D97706", total: 509.15, percentage: 31.1 },
    { category_id: "b", category_name: "Compras pessoais", category_color: "#2563EB", total: 489.9, percentage: 29.9 },
    { category_id: "c", category_name: "Moradia", category_color: "#0F766E", total: 274.17, percentage: 16.7 },
  ],
  commitments_summary: { installments_count: 2, installments_total: 764.07, refunds_count: 0, refunds_total: 0 },
  spending_pace: {
    cycle_start: "2026-10-31", cycle_end: "2026-11-30",
    current: daily(28, (d) => (d === 28 ? 1638.25 : d * 10)),
    previous: { cycle_start: "2026-10-01", cycle_end: "2026-10-30", points: daily(28, (d) => (d >= 20 ? 1164.3 : d * 10)) },
  },
  changes: { previous_available: true, items: [
    { change_type: "new", change_amount: null }, { change_type: "new", change_amount: null },
    { change_type: "removed", change_amount: null }, { change_type: "changed_value", change_amount: 10 },
  ] },
});
const args64 = (o = {}) => ({
  invoice: massa(), limit: limitState({ credit_limit: 8000, used_limit: 7260.87, currency: "BRL" }), today: "2026-11-27", currency: "BRL",
  historyTotals: [900, 1000, 1100, 1200, 1164.3, 1638.25], budgetCategoryIds: ["a"], ...o,
});
const byId = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]));

describe("N64 resumo da fatura no celular", () => {
  it("the 6 themes in the fixed order", () => {
    expect(mobileSummary(args64()).map((r) => r.id)).toEqual(["comparison", "limit", "pace", "changes", "categories", "commitments"]);
  });
  it("massa: +40,7% · 91% · +R$ 473,95 · 4 · R$ 509,15 · R$ 764,07 e barra 47%", () => {
    const r = byId(mobileSummary(args64()));
    expect(r.comparison.value).toBe("+40,7%");
    expect(r.limit.value).toBe("91%");
    expect(r.pace.value).toBe("+R$ 473,95");
    expect(r.changes.value).toBe("4");
    expect(r.categories.value).toBe("R$ 509,15");
    expect(r.commitments.value).toBe("R$ 764,07");
    expect(r.commitments.bar).toEqual({ percent: 47 });
  });
  it("metas", () => {
    const r = byId(mobileSummary(args64()));
    expect(r.comparison.meta).toBe("vs outubro · 23,6% acima da média");
    expect(r.limit.meta).toBe("livre: R$ 739,13 de R$ 8.000,00");
    expect(r.pace.meta).toBe("R$ 473,95 a mais que outubro");
    expect(r.changes.meta).toBe("2 novas · 1 saiu · 1 subiu");
    expect(r.categories.meta).toBe("maior: Alimentação · 1 com orçamento");
    expect(r.commitments.meta).toBe("2 parcelas · nenhum estorno");
  });
  it("comparison mini: the 6 totals, height = value / max (min 10%)", () => {
    const { mini } = byId(mobileSummary(args64())).comparison;
    expect(mini.values).toEqual([90000, 100000, 110000, 120000, 116430, 163825]);
    expect(mini.heights[5]).toBe(100);
    expect(mini.heights[0]).toBeCloseTo((900 / 1638.25) * 100, 6);
    const tiny = byId(mobileSummary(args64({ historyTotals: [1, 1000, 1000, 1000, 1000, 1000] }))).comparison.mini;
    expect(tiny.heights[0]).toBe(10);
  });
  it("comparison meta: below the average, no average", () => {
    const inv = massa();
    inv.six_month_average = 2000;
    expect(byId(mobileSummary(args64({ invoice: inv }))).comparison.meta).toBe("vs outubro · 18,1% abaixo da média");
    const none = massa();
    none.six_month_average = null;
    expect(byId(mobileSummary(args64({ invoice: none }))).comparison.meta).toBe("vs outubro");
  });
  it("limit: bar = percent; conferir and unknown never show a percentage", () => {
    expect(byId(mobileSummary(args64())).limit.bar).toEqual({ percent: 91, tone: "card" });
    const over = byId(mobileSummary(args64({ limit: limitState({ credit_limit: 1000, used_limit: 1078.47, currency: "BRL" }) }))).limit;
    expect(over.value).toBe("—");
    expect(over.meta).toBe("Limite: conferir");
    expect(over.bar).toEqual({ percent: 100, tone: "amber" });
    const unknown = byId(mobileSummary(args64({ limit: limitState({ credit_limit: 8000, used_limit: null, currency: "BRL" }) }))).limit;
    expect(unknown.value).toBe("—");
    expect(unknown.bar).toBeNull();
  });
  it("pace: carries the last cumulative to the same day of the previous cycle", () => {
    // previous has points only up to day 28 and the last purchase on day 20: carried
    expect(byId(mobileSummary(args64())).pace.value).toBe("+R$ 473,95");
  });
  it("pace mini: 6 equal points of the cycle up to today; last = today", () => {
    const { mini } = byId(mobileSummary(args64())).pace;
    expect(mini.values).toEqual([5000, 9000, 14000, 19000, 23000, 163825].map((v) => v));
    expect(mini.heights[5]).toBe(100);
  });
  it("pace: less than last month is 'a menos'; a closed invoice uses the last point", () => {
    const inv = massa();
    inv.spending_pace.previous.points = daily(28, () => 2000);
    const r = byId(mobileSummary(args64({ invoice: inv })));
    expect(r.pace.value).toBe("−R$ 361,75");
    expect(r.pace.meta).toBe("R$ 361,75 a menos que outubro");
    const closed = massa();
    closed.status = "closed";
    closed.spending_pace.current = daily(30, (d) => (d === 30 ? 1700 : d * 10));
    closed.spending_pace.previous.points = daily(30, (d) => (d === 30 ? 1500 : d));
    expect(byId(mobileSummary(args64({ invoice: closed, today: "2026-12-20" }))).pace.value).toBe("+R$ 200,00");
  });
  it("pace without the previous cycle: a dash and the D-3 text; the mini stays", () => {
    const inv = massa();
    inv.spending_pace.previous = null;
    const p = byId(mobileSummary(args64({ invoice: inv }))).pace;
    expect(p.value).toBe("—");
    expect(p.meta).toBe("sem outubro para comparar");
    expect(p.mini).not.toBeNull();
    const nopace = massa();
    nopace.spending_pace = null;
    expect(byId(mobileSummary(args64({ invoice: nopace }))).pace).toMatchObject({ value: "—", mini: null });
  });
  it("changes: previous not available is a dash with the T151 text", () => {
    const inv = massa();
    inv.changes = { previous_available: false, items: [] };
    const c = byId(mobileSummary(args64({ invoice: inv }))).changes;
    expect(c.value).toBe("—");
    expect(c.meta).toBe("Sem fatura de outubro para comparar.");
    inv.changes = null;
    expect(byId(mobileSummary(args64({ invoice: inv }))).changes.value).toBe("—");
  });
  it("changes: plurals and 'caiu'", () => {
    const inv = massa();
    inv.changes.items = [
      { change_type: "new" }, { change_type: "removed" }, { change_type: "removed" },
      { change_type: "changed_value", change_amount: 5 }, { change_type: "changed_value", change_amount: 7 },
      { change_type: "changed_value", change_amount: -3 },
    ];
    const c = byId(mobileSummary(args64({ invoice: inv }))).changes;
    expect(c.value).toBe("6");
    expect(c.meta).toBe("1 nova · 2 saíram · 2 subiram · 1 caiu");
    inv.changes.items = [{ change_type: "changed_value", change_amount: -3 }, { change_type: "changed_value", change_amount: -4 }];
    expect(byId(mobileSummary(args64({ invoice: inv }))).changes.meta).toBe("2 caíram");
  });
  it("categories: bar = percentage of each category in its color, desc; budgets", () => {
    const c = byId(mobileSummary(args64())).categories;
    expect(c.bar).toEqual({ segments: [{ percent: 31.1, color: "#D97706" }, { percent: 29.9, color: "#2563EB" }, { percent: 16.7, color: "#0F766E" }] });
    expect(byId(mobileSummary(args64({ budgetCategoryIds: [] }))).categories.meta).toBe("maior: Alimentação · sem orçamento");
    expect(byId(mobileSummary(args64({ budgetCategoryIds: null }))).categories.meta).toBe("maior: Alimentação");
    expect(byId(mobileSummary(args64({ budgetCategoryIds: ["a", "b", "zzz"] }))).categories.meta).toBe("maior: Alimentação · 2 com orçamento");
  });
  it("commitments: refunds in the meta; the bar is installments / total", () => {
    const inv = massa();
    inv.commitments_summary = { installments_count: 1, installments_total: 100, refunds_count: 2, refunds_total: 50 };
    const c = byId(mobileSummary(args64({ invoice: inv }))).commitments;
    expect(c.meta).toBe("1 parcela · 2 estornos · R$ 50,00");
    expect(c.bar).toEqual({ percent: 6 });
    inv.commitments_summary.refunds_count = 1;
    expect(byId(mobileSummary(args64({ invoice: inv }))).commitments.meta).toBe("1 parcela · 1 estorno · R$ 50,00");
  });
  it("a zero from the BE is a fact (R$ 0,00); an absent summary is a dash", () => {
    const inv = massa();
    inv.commitments_summary = { installments_count: 0, installments_total: 0, refunds_count: 0, refunds_total: 0 };
    const c = byId(mobileSummary(args64({ invoice: inv }))).commitments;
    expect(c.value).toBe("R$ 0,00");
    expect(c.bar).toEqual({ percent: 0 });
    inv.commitments_summary = null;
    expect(byId(mobileSummary(args64({ invoice: inv }))).commitments).toMatchObject({ value: "—", bar: null, meta: null });
  });
  it("null data: the value is a dash and the mini goes away, never 0", () => {
    const inv = massa();
    inv.previous_month_total = null;
    inv.month_over_month_change = null;
    const r = byId(mobileSummary(args64({ invoice: inv, historyTotals: null })));
    expect(r.comparison.value).toBe("—");
    expect(r.comparison.mini).toBeNull();
    const partial = byId(mobileSummary(args64({ historyTotals: [1, null, 3, 4, 5, 6] }))).comparison.mini;
    expect(partial).toBeNull();
  });
  it("an invoice with no purchase shows only comparison and limit", () => {
    const inv = massa();
    inv.items_count = 0;
    expect(mobileSummary(args64({ invoice: inv })).map((r) => r.id)).toEqual(["comparison", "limit"]);
  });
});
