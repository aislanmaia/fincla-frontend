import { describe, it, expect } from "vitest";
import {
  limitState, usagePercent, limitLine, limitConferirDetail, futureInstallmentsCents, usageComposition,
} from "../limit.js";

const principal = { credit_limit: 8000, used_limit: 7260.87, currency: "BRL" };

describe("N4 estado do limite", () => {
  it("ok: livre = limite - usado in cents", () => {
    expect(limitState(principal)).toMatchObject({ state: "ok", limitCents: 800000, usedCents: 726087, freeCents: 73913, currency: "BRL" });
  });
  it("conferir: used above the limit, excess in cents", () => {
    expect(limitState({ credit_limit: 1000, used_limit: 1078.47, currency: "BRL" })).toMatchObject({ state: "conferir", excessCents: 7847 });
  });
  it("one cent above is conferir (the 1-cent overflow)", () => {
    expect(limitState({ credit_limit: 1000, used_limit: 1000.01, currency: "BRL" })).toMatchObject({ state: "conferir", excessCents: 1 });
    expect(limitState({ credit_limit: 1000, used_limit: 999.99, currency: "BRL" })).toMatchObject({ state: "ok", freeCents: 1 });
  });
  it("used == limit is ok with R$ 0,00 free (T120)", () => {
    expect(limitState({ credit_limit: 1000, used_limit: 1000, currency: "BRL" })).toMatchObject({ state: "ok", freeCents: 0 });
  });
  it("no limit (null or 0) is sem-limite, even with a used value", () => {
    expect(limitState({ credit_limit: null, used_limit: 50, currency: "BRL" }).state).toBe("sem-limite");
    expect(limitState({ credit_limit: 0, used_limit: 50, currency: "BRL" }).state).toBe("sem-limite");
    expect(limitState({ credit_limit: "0.00", used_limit: null, currency: "BRL" }).state).toBe("sem-limite");
  });
  it("used_limit null is desconhecido: never ok with a free value of R$ 0,00", () => {
    const s = limitState({ credit_limit: 8000, used_limit: null, currency: "BRL" });
    expect(s.state).toBe("desconhecido");
    expect(s.freeCents).toBeNull();
    expect(s.usedCents).toBeNull();
  });
  it("accepts canonical money and keeps the card's currency, never BRL", () => {
    const s = limitState({ credit_limit: { amount: "5000.00", currency: "USD" }, used_limit: { amount: "100.50", currency: "USD" }, currency: "USD" });
    expect(s).toMatchObject({ state: "ok", currency: "USD", freeCents: 489950 });
    expect(limitState({ credit_limit: 100, used_limit: 10 }).currency).toBeNull();
  });
});

describe("N5 percentual", () => {
  it("rounds to an integer; 70% and up is Atenção; never red", () => {
    expect(usagePercent(limitState(principal))).toEqual({ percent: 91, attention: true });
    expect(usagePercent(limitState({ credit_limit: 1000, used_limit: 695, currency: "BRL" }))).toEqual({ percent: 70, attention: true });
    expect(usagePercent(limitState({ credit_limit: 1000, used_limit: 694, currency: "BRL" }))).toEqual({ percent: 69, attention: false });
    expect(usagePercent(limitState({ credit_limit: 1000, used_limit: 0, currency: "BRL" }))).toEqual({ percent: 0, attention: false });
  });
  it("only in ok", () => {
    expect(usagePercent(limitState({ credit_limit: 1000, used_limit: 1078.47, currency: "BRL" }))).toBeNull();
    expect(usagePercent(limitState({ credit_limit: null, used_limit: 1, currency: "BRL" }))).toBeNull();
    expect(usagePercent(limitState({ credit_limit: 10, used_limit: null, currency: "BRL" }))).toBeNull();
  });
});

describe("N6 linha do limite", () => {
  it("ok", () => {
    const l = limitLine(limitState(principal));
    expect(l.text).toBe("Limite: R$ 739,13 livres de R$ 8.000,00 · conta esta fatura e as parcelas que ainda vêm");
    expect(l.short).toBe("R$ 739,13 livres");
    expect(l.bar).toEqual({ percent: 91, tone: "card" });
    expect(l.dot).toBe(false);
  });
  it("ok with zero free", () => {
    expect(limitLine(limitState({ credit_limit: 1000, used_limit: 1000, currency: "BRL" })).short).toBe("R$ 0,00 livres");
  });
  it("conferir: amber dot, full amber bar, no percent, never 'R$ 0,00 disponível'", () => {
    const l = limitLine(limitState({ credit_limit: 1000, used_limit: 1078.47, currency: "BRL" }));
    expect(l.text).toBe("Limite: conferir");
    expect(l.short).toBe("Limite: conferir");
    expect(l.dot).toBe(true);
    expect(l.bar).toEqual({ percent: 100, tone: "amber" });
    expect(l.text).not.toMatch(/0,00|disponível/);
  });
  it("sem-limite: no bar", () => {
    const l = limitLine(limitState({ credit_limit: null, used_limit: null, currency: "BRL" }));
    expect(l.text).toBe("Limite não informado · Informar limite");
    expect(l.short).toBe("Limite não informado");
    expect(l.bar).toBeNull();
  });
  it("desconhecido", () => {
    const l = limitLine(limitState({ credit_limit: 8000, used_limit: null, currency: "BRL" }));
    expect(l.text).toBe("Limite: —");
    expect(l.bar).toBeNull();
  });
});

describe("N7 detalhe de Limite: conferir", () => {
  const s = limitState({ credit_limit: 1000, used_limit: 1078.47, currency: "BRL" });
  it("text, mark-paid offer for the oldest closed/overdue and edit", () => {
    expect(limitConferirDetail(s, { oldestClosed: { year: 2026, month: 11 } })).toEqual({
      text: "Os lançamentos passam R$ 78,47 do limite cadastrado (R$ 1.000,00). Confira o limite ou se alguma fatura já foi paga.",
      markPaidLabel: "Marcar fatura de novembro como paga",
      editLabel: "Editar limite",
    });
  });
  it("no closed/overdue invoice: no mark-paid", () => {
    expect(limitConferirDetail(s, {}).markPaidLabel).toBeNull();
  });
  it("only for conferir", () => {
    expect(limitConferirDetail(limitState(principal), {})).toBeNull();
  });
});

const sr = (...amounts) => ({ complete: true, series: amounts.map((a, i) => ({ series_id: `s${i}`, remaining_amount: a })) });
const entry = (status, amt) => ({ status, installments_amount: amt });

describe("N8 parcelas futuras", () => {
  it("Σ remaining - Σ installments of the unpaid invoices up to the open one", () => {
    expect(futureInstallmentsCents({ remainingBalance: sr(3919.2, 2467.49), byInvoice: [entry("open", 764.07), entry("forecast", 764.07)] })).toBe(562262);
    expect(futureInstallmentsCents({ remainingBalance: sr(466.6), byInvoice: [entry("overdue", 0), entry("open", 233.3), entry("forecast", 233.3)] })).toBe(23330);
  });
  it("counts closed and overdue invoices before the open one", () => {
    expect(futureInstallmentsCents({ remainingBalance: sr(1000), byInvoice: [entry("closed", 100), entry("open", 200), entry("forecast", 200)] })).toBe(70000);
  });
  it("an overdue invoice is discounted; a paid entry is not (false green)", () => {
    const e = (status, amt) => ({ status, installments_amount: amt });
    expect(futureInstallmentsCents({ remainingBalance: sr(1000), byInvoice: [e("overdue", 100), e("paid", 50), e("open", 200), e("forecast", 200)] })).toBe(70000);
  });
  it("complete=false, unknown amounts or no by_invoice are null", () => {
    expect(futureInstallmentsCents({ remainingBalance: { ...sr(10), complete: false }, byInvoice: [entry("open", 1)] })).toBeNull();
    expect(futureInstallmentsCents({ remainingBalance: sr(null), byInvoice: [entry("open", 1)] })).toBeNull();
    expect(futureInstallmentsCents({ remainingBalance: sr(10), byInvoice: [entry("open", null)] })).toBeNull();
    expect(futureInstallmentsCents({ remainingBalance: sr(10), byInvoice: null })).toBeNull();
    expect(futureInstallmentsCents({ remainingBalance: null, byInvoice: [] })).toBeNull();
  });
});

describe("N8 composição do uso", () => {
  it("esta fatura + parcelas das próximas, only when the parts add up to used_limit", () => {
    const c = usageComposition({ usedCents: 726087, overdueCents: [], openCents: 163825, futureCents: 562262, currency: "BRL" });
    expect(c.text).toBe("Esta fatura (R$ 1.638,25) + parcelas das próximas (R$ 5.622,62).");
    expect(c.rows.map((r) => r.label)).toEqual(["Fatura aberta", "Parcelas das próximas faturas"]);
  });
  it("with overdue invoices", () => {
    const c = usageComposition({ usedCents: 100000, overdueCents: [31576], openCents: 52941, futureCents: 15483, currency: "BRL" });
    expect(c.text).toBe("R$ 315,76 vencida + R$ 529,41 aberta + R$ 154,83 de parcelas");
    expect(c.rows).toEqual([
      { label: "Fatura vencida", value: "R$ 315,76" },
      { label: "Fatura aberta", value: "R$ 529,41" },
      { label: "Parcelas das próximas faturas", value: "R$ 154,83" },
    ]);
  });
  it("does not add up (by 1 cent) or any part unknown: no composition", () => {
    expect(usageComposition({ usedCents: 726088, overdueCents: [], openCents: 163825, futureCents: 562262, currency: "BRL" })).toBeNull();
    expect(usageComposition({ usedCents: 726087, overdueCents: [], openCents: null, futureCents: 562262, currency: "BRL" })).toBeNull();
    expect(usageComposition({ usedCents: 726087, overdueCents: [null], openCents: 1, futureCents: 1, currency: "BRL" })).toBeNull();
    expect(usageComposition({ usedCents: null, overdueCents: [], openCents: 1, futureCents: 1, currency: "BRL" })).toBeNull();
  });
});
