import { describe, it, expect } from "vitest";
import { forecastEntry, forecastParts, commitmentRatio, reliefList, reliefHeadline } from "../commitments.js";

const ent = (year, month, status, o = {}) => ({
  invoice: { year, month }, status, installments_amount: "0.00", recurring_posted_amount: "0.00", posted_amount: "0.00",
  expected_monthly_amount: "0.00", expected_annual_amount: "0.00", expected_recurring_amount: "0.00", projected_total: "0.00", ...o,
});
const dez = ent(2026, 12, "forecast", {
  installments_amount: "764.07", recurring_posted_amount: "0.00", posted_amount: "764.07",
  expected_monthly_amount: "238.10", expected_annual_amount: "199.00", expected_recurring_amount: "437.10", projected_total: "1201.17",
});
const principal = [ent(2026, 11, "open", { installments_amount: "764.07", posted_amount: "1638.25", projected_total: "1638.25" }), dez];

describe("N57a qual é a 'já prevista'", () => {
  it("the first entry after the open one", () => {
    expect(forecastEntry(principal).invoice).toEqual({ year: 2026, month: 12 });
    expect(forecastEntry(principal).totalCents).toBe(120117);
  });
  it("Loja: open dez → janeiro; overdue before the open one does not count", () => {
    const loja = [ent(2026, 11, "overdue"), ent(2026, 12, "open"), ent(2027, 1, "forecast", { projected_total: "233.30" })];
    expect(forecastEntry(loja)).toMatchObject({ invoice: { year: 2027, month: 1 }, totalCents: 23330 });
  });
  it("nothing after the open one: the block disappears", () => {
    expect(forecastEntry([ent(2026, 11, "open")])).toBeNull();
    expect(forecastEntry([])).toBeNull();
    expect(forecastEntry(null)).toBeNull();
  });
  it("unknown projected total is null, not zero", () => {
    expect(forecastEntry([ent(2026, 11, "open"), ent(2026, 12, "forecast", { projected_total: null })]).totalCents).toBeNull();
  });
});

describe("N57b partes da barra 'já prevista'", () => {
  it("dez: 764,07 + 238,10 + 199,00 = 1.201,17 in cents", () => {
    const p = forecastParts(dez);
    expect(p.parts.map((x) => [x.label, x.cents])).toEqual([["Parcelas", 76407], ["Assinaturas", 23810], ["Plano anual", 19900]]);
    expect(p.parts.reduce((a, x) => a + x.cents, 0)).toBe(120117);
    expect(p.totalCents).toBe(120117);
    expect(p.consistent).toBe(true);
    expect(p.layout).toBe("row");
  });
  it("Assinaturas = expected monthly + already posted recurring; Outras compras = what is left, only if > 0; 4 parts → 2×2", () => {
    const e = ent(2026, 12, "forecast", {
      installments_amount: "100.00", recurring_posted_amount: "40.00", posted_amount: "190.00",
      expected_monthly_amount: "10.00", expected_annual_amount: "20.00", expected_recurring_amount: "30.00", projected_total: "220.00",
    });
    const p = forecastParts(e);
    expect(p.parts.map((x) => [x.label, x.cents])).toEqual([["Parcelas", 10000], ["Assinaturas", 5000], ["Plano anual", 2000], ["Outras compras", 5000]]);
    expect(p.consistent).toBe(true);
    expect(p.layout).toBe("2x2");
  });
  it("a zero part disappears", () => {
    const e = ent(2026, 12, "forecast", { installments_amount: "50.00", posted_amount: "50.00", projected_total: "50.00" });
    expect(forecastParts(e).parts.map((x) => x.label)).toEqual(["Parcelas"]);
  });
  it("parts that do not add up to the total are flagged (1 cent off)", () => {
    expect(forecastParts({ ...dez, projected_total: "1201.18" }).consistent).toBe(false);
  });
  it("an unknown amount: no parts", () => {
    expect(forecastParts({ ...dez, installments_amount: null })).toBeNull();
    expect(forecastParts(null)).toBeNull();
  });
});

describe("N59 comprometimento mensal", () => {
  it("massa: (764,07 + 238,10) / 8.000 = 12,5%, no label", () => {
    expect(commitmentRatio({ installmentsCents: 76407, monthlyTotalCents: 23810, limitCents: 800000 })).toEqual({ percent: 12.5, text: "12,5%", elevated: false });
  });
  it("30% and up is 'Elevado'", () => {
    expect(commitmentRatio({ installmentsCents: 150000, monthlyTotalCents: 90000, limitCents: 800000 })).toMatchObject({ percent: 30, elevated: true });
    expect(commitmentRatio({ installmentsCents: 150000, monthlyTotalCents: 89200, limitCents: 800000 })).toMatchObject({ percent: 29.9, elevated: false });
  });
  it("29,96% rounds to 30,0% and is 'Elevado' (never floor)", () => {
    expect(commitmentRatio({ installmentsCents: 200000, monthlyTotalCents: 99600, limitCents: 1000000 })).toEqual({ percent: 30, text: "30,0%", elevated: true });
    expect(commitmentRatio({ installmentsCents: 200000, monthlyTotalCents: 99400, limitCents: 1000000 })).toMatchObject({ percent: 29.9, elevated: false });
  });
  it("unknown monthly total: null, never a percentage from the installments alone", () => {
    expect(commitmentRatio({ installmentsCents: 76407, monthlyTotalCents: null, limitCents: 800000 })).toBeNull();
  });
  it("no limit: 'Limite não informado', no percentage; unknown inputs are null", () => {
    expect(commitmentRatio({ installmentsCents: 1, monthlyTotalCents: 1, limitCents: null })).toEqual({ noLimit: true, text: "Limite não informado" });
    expect(commitmentRatio({ installmentsCents: 1, monthlyTotalCents: 1, limitCents: 0 }).noLimit).toBe(true);
    expect(commitmentRatio({ installmentsCents: null, monthlyTotalCents: 1, limitCents: 100 })).toBeNull();
  });
});

describe("N60/N60a quando alivia", () => {
  // Notebook 10x R$ 489,90 (nov/26 = 3/10 ... jun/27 = 10/10); Geladeira 12x (nov/26 = 4/12 ... jul/27 = 12/12 = 274,13)
  const months = Array.from({ length: 10 }, (_, i) => ({ year: 2026 + Math.floor((10 + i) / 12), month: ((10 + i) % 12) + 1 }));
  const byInvoice = months.map((m, i) => ({
    invoice: m, status: i === 0 ? "open" : "forecast",
    installments: [
      ...(i <= 7 ? [{ series_id: "nb", installment_number: 3 + i, amount: "489.90" }] : []),
      ...(i <= 8 ? [{ series_id: "gel", installment_number: 4 + i, amount: i === 8 ? "274.13" : "274.17" }] : []),
    ],
  }));
  const series = [{ series_id: "gel", description: "Geladeira" }, { series_id: "nb", description: "Notebook Dell" }];
  it("by purchase: the invoice after the last installment, with the LAST installment's value; in invoice order", () => {
    const l = reliefList({ byInvoice, series, currency: "BRL" });
    expect(l.map((x) => x.text)).toEqual(["Fatura de julho/27 · −R$ 489,90", "Fatura de agosto/27 · −R$ 274,13"]);
    expect(l.map((x) => x.description)).toEqual(["Notebook Dell", "Geladeira"]);
    expect(l[1]).toMatchObject({ amountCents: 27413, reliefInvoice: { year: 2027, month: 8 }, lastInvoice: { year: 2027, month: 7 } });
  });
  it("a moved installment alone: the last one comes from the data", () => {
    const moved = byInvoice.map((e, i) => (i === 9 ? { ...e, installments: [{ series_id: "nb", installment_number: 10, amount: "489.90" }] } : e));
    // nb's last is now in the 10th entry (ago/27) → relief in set/27
    const nb = reliefList({ byInvoice: moved, series, currency: "BRL" }).find((x) => x.seriesId === "nb");
    expect(nb.reliefInvoice).toEqual({ year: 2027, month: 9 });
  });
  it("N3: a 30x purchase whose last installment is beyond the window: invoice of n + remaining, not the last visible", () => {
    const by = Array.from({ length: 25 }, (_, i) => ({
      invoice: { year: 2026 + Math.floor((10 + i) / 12), month: ((10 + i) % 12) + 1 }, status: i ? "forecast" : "open",
      installments: [{ series_id: "s", installment_number: 2 + i, total_installments: 30, amount: "100.00" }],
    }));
    const l = reliefList({ byInvoice: by, series: [{ series_id: "s", description: "Sofá" }], currency: "BRL" });
    // 26/30 sits on nov/28; the 30th is on mar/29 → relief in abr/29 (estimated)
    expect(l[0]).toMatchObject({ lastInvoice: { year: 2029, month: 3 }, reliefInvoice: { year: 2029, month: 4 } });
  });
  const nbWindow = (len, place) => {
    const inv = (i) => ({ year: 2026 + Math.floor((10 + i) / 12), month: ((10 + i) % 12) + 1 });
    const by = Array.from({ length: len }, (_, i) => ({ invoice: inv(i), status: i ? "forecast" : "open", installments: [] }));
    for (let n = 3; n <= 10; n++) by[place(n)].installments.push({ series_id: "nb", installment_number: n, total_installments: 10, amount: "489.90" });
    return by;
  };
  const nb = [{ series_id: "nb", description: "Notebook" }];
  it("N60: 5/10 moved to ago/27 after the 10/10 (jun/27): the last ENTRY of the series rules, relief in set/27, not estimated", () => {
    const l = reliefList({ byInvoice: nbWindow(10, (n) => (n === 5 ? 9 : n - 3)), series: nb, currency: "BRL" });
    expect(l[0]).toMatchObject({ lastInvoice: { year: 2027, month: 8 }, reliefInvoice: { year: 2027, month: 9 }, estimated: false, amountCents: 48990 });
  });
  it("N60: 10/10 moved to before the 9/10: the last entry is the 9/10's, relief in jun/27", () => {
    const l = reliefList({ byInvoice: nbWindow(8, (n) => (n === 10 ? 3 : n - 3)), series: nb, currency: "BRL" });
    expect(l[0]).toMatchObject({ reliefInvoice: { year: 2027, month: 6 }, estimated: false });
  });
  it("estimated only when the last-numbered installment is not in any entry of the series", () => {
    const l = reliefList({ byInvoice: nbWindow(8, (n) => n - 3).map((e) => ({ ...e, installments: e.installments.filter((i) => i.installment_number < 10) })), series: nb, currency: "BRL" });
    expect(l[0]).toMatchObject({ estimated: true });
  });
  it("the last invoice sums every installment of the series in it (two moved there)", () => {
    const by = [
      { invoice: { year: 2026, month: 11 }, status: "open", installments: [{ series_id: "s", installment_number: 1, total_installments: 3, amount: "10.00" }] },
      { invoice: { year: 2026, month: 12 }, status: "forecast", installments: [{ series_id: "s", installment_number: 2, total_installments: 3, amount: "10.00" }, { series_id: "s", installment_number: 3, total_installments: 3, amount: "10.01" }] },
    ];
    expect(reliefList({ byInvoice: by, series: [{ series_id: "s", description: "X" }], currency: "BRL" })[0]).toMatchObject({ amountCents: 2001, text: "Fatura de janeiro/27 · −R$ 20,01" });
  });
  it("currency comes from the Money of the installment; the parameter is only a fallback", () => {
    const by = [{ invoice: { year: 2026, month: 11 }, status: "open", installments: [{ series_id: "s", installment_number: 1, total_installments: 1, amount: { amount: "5.00", currency: "USD" } }] }];
    expect(reliefList({ byInvoice: by, series: [{ series_id: "s", description: "X" }], currency: "BRL" })[0].text).toBe("Fatura de dezembro/26 · −US$ 5,00");
  });
  it("a series not found in the window is skipped, not invented", () => {
    const l = reliefList({ byInvoice, currency: "BRL", series: [...series, { series_id: "x", description: "Sofá" }] });
    expect(l.map((x) => x.seriesId)).not.toContain("x");
  });
  it("no installments: empty (the block disappears)", () => {
    expect(reliefList({ byInvoice: [], series: [] })).toEqual([]);
    expect(reliefList({ byInvoice: null, series })).toEqual([]);
  });
  it("N60a: the number on top = the invoice after the card's last installment", () => {
    expect(reliefHeadline(reliefList({ byInvoice, series, currency: "BRL" }))).toEqual({ valueLabel: "ago/27", detail: "última parcela na fatura de jul/27" });
    expect(reliefHeadline([])).toBeNull();
  });
});
