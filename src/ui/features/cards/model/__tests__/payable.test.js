import { describe, it, expect } from "vitest";
import { toInvoice as realToInvoice } from "../invoiceStatus.js";
const toInvoice = (raw, currency) => realToInvoice(raw, currency, { today: "2026-11-27" });
import { pickInvoice } from "../../../dashboard/invoicesView.js";
import { focusInvoice, payableUntil, laterInvoices, payBar, nextDue, nextDueParts, committedInstallments } from "../payable.js";

const inv = (o, cur = "BRL") => toInvoice({ year: 2026, month: 11, status: "open", is_overdue: false, closing_date: "2026-11-30", due_date: "2026-12-07", total_amount: "1.00", items_count: 3, ...o }, cur);

const principalNov = inv({ total_amount: "1638.25" });
const lojaNov = inv({ status: "open", closing_date: "2026-11-10", is_overdue: true, days_overdue: 10, closing_date: "2026-11-10", due_date: "2026-11-17", total_amount: "315.76" });
const lojaDez = inv({ month: 12, closing_date: "2026-12-10", due_date: "2026-12-17", total_amount: "529.41" });
const travelNov = inv({ status: "open", closing_date: "2026-11-10", closing_date: "2026-11-10", due_date: "2026-12-02", total_amount: "1165.18" });

const principal = { card: { id: 1, description: "Principal", currency: "BRL", color: "#2563EB" }, focus: principalNov, overdue: [], unpaid: [principalNov] };
const loja = { card: { id: 2, description: "Loja", currency: "BRL", color: "#D97706" }, focus: lojaNov, overdue: [lojaNov], unpaid: [lojaNov, lojaDez] };
const travel = { card: { id: 3, description: "Travel", currency: "BRL", color: "#0F766E" }, focus: travelNov, overdue: [], unpaid: [travelNov] };
const archived = { card: { id: 4, description: "Velho", currency: "BRL", archived_at: "2026-10-01" }, focus: inv({ status: "open", closing_date: "2026-11-10", is_overdue: true, due_date: "2026-10-01", total_amount: "999.00" }), overdue: [inv({ status: "open", closing_date: "2026-11-10", is_overdue: true, due_date: "2026-10-01", total_amount: "999.00" })], unpaid: [] };
const all = [principal, loja, travel, archived];

describe("N10 fatura em foco", () => {
  it("overdue oldest, else closed oldest, else open, else none", () => {
    expect(focusInvoice([principalNov])).toBe(principalNov);
    expect(focusInvoice([lojaNov, lojaDez])).toBe(lojaNov);
    expect(focusInvoice([travelNov])).toBe(travelNov);
    expect(focusInvoice([])).toBeNull();
    expect(focusInvoice(null)).toBeNull();
  });
  it("overdue beats an older closed invoice; the oldest overdue wins; closed beats open", () => {
    const o1 = inv({ month: 9, status: "open", closing_date: "2026-11-10", is_overdue: true, due_date: "2026-10-07" });
    const o2 = inv({ month: 10, status: "open", closing_date: "2026-11-10", is_overdue: true, due_date: "2026-11-07" });
    const c = inv({ month: 8, status: "open", closing_date: "2026-11-10", due_date: "2026-12-05" });
    expect(focusInvoice([c, o2, o1, principalNov])).toBe(o1);
    expect(focusInvoice([principalNov, c])).toBe(c);
  });
  it("paid invoices are never the focus", () => {
    expect(focusInvoice([inv({ status: "paid" })])).toBeNull();
  });
});

describe("N11 a pagar até", () => {
  const p = payableUntil(all);
  it("massa: R$ 3.119,19 · 07/12 · 3 faturas", () => {
    expect(p.label).toBe("A pagar até 07/12 · 3 faturas");
    expect(p.dueDate).toBe("2026-12-07");
    expect(p.count).toBe(3);
    expect(p.totalText).toBe("R$ 3.119,19");
    expect(p.items.map((e) => e.cardName)).toEqual(["Loja", "Travel", "Principal"]);
  });
  it("archived cards are out", () => {
    expect(p.items.some((e) => e.cardId === 4)).toBe(false);
  });
  it("1 fatura", () => {
    expect(payableUntil([travel]).label).toBe("A pagar até 02/12 · 1 fatura");
  });
  it("a card with 2 overdue invoices counts 2 (and the focus that is also overdue is not doubled)", () => {
    const o1 = inv({ month: 9, status: "open", closing_date: "2026-11-10", is_overdue: true, due_date: "2026-10-07", total_amount: "10.00" });
    const o2 = inv({ month: 10, status: "open", closing_date: "2026-11-10", is_overdue: true, due_date: "2026-11-07", total_amount: "20.00" });
    const c = { card: { id: 9, description: "X", currency: "BRL" }, focus: o1, overdue: [o1, o2], unpaid: [o1, o2] };
    const r = payableUntil([c]);
    expect(r.count).toBe(2);
    expect(r.totalText).toBe("R$ 30,00");
  });
  it("a focus with total 0 is not payable; a focus with unknown total is counted as incomplete", () => {
    const zero = { ...principal, focus: inv({ total_amount: "0.00" }) };
    expect(payableUntil([zero])).toBeNull();
    const unknown = { ...principal, focus: inv({ total_amount: null }) };
    const r = payableUntil([unknown, travel]);
    expect(r.count).toBe(2);
    expect(r.totalText).toBe("R$ 1.165,18 · 1 cartão sem valor");
  });
  it("nothing to pay is null", () => {
    expect(payableUntil([])).toBeNull();
    expect(payableUntil([{ ...principal, focus: null }])).toBeNull();
  });
  it("a card with two invoices without value is one card without value", () => {
    const o1 = inv({ month: 9, status: "open", is_overdue: true, due_date: "2026-10-07", total_amount: null });
    const o2 = inv({ month: 10, status: "open", is_overdue: true, due_date: "2026-11-07", total_amount: null });
    const c = { card: { id: 9, description: "X", currency: "BRL" }, focus: o1, overdue: [o1, o2], unpaid: [o1, o2] };
    expect(payableUntil([c, travel]).totalText).toBe("R$ 1.165,18 · 1 cartão sem valor");
  });
  it("two currencies are never added", () => {
    const usd = { card: { id: 7, description: "Travel US", currency: "USD" }, focus: inv({ status: "open", closing_date: "2026-11-10", due_date: "2026-12-03", total_amount: "312.40" }, "USD"), overdue: [], unpaid: [] };
    expect(payableUntil([loja, usd]).totalText).toBe("R$ 315,76 + US$ 312,40");
  });
});

describe("empate de vencimento (fixtures com due_date igual)", () => {
  const sameDay = (id, name, total, month = 11) => ({
    card: { id, description: name, currency: "BRL", color: `#00000${id}` }, overdue: [],
    focus: inv({ month, status: "open", closing_date: "2026-11-10", due_date: "2026-12-02", total_amount: total }),
    unpaid: [inv({ month, status: "open", closing_date: "2026-11-10", due_date: "2026-12-02", total_amount: total })],
  });
  it("N11/N13: same due date goes by card name, whatever the input order", () => {
    const b = sameDay(5, "Beta", "20.00");
    const a = sameDay(6, "Alfa", "10.00");
    for (const order of [[b, a], [a, b]]) {
      const p = payableUntil(order);
      expect(p.items.map((e) => e.cardName)).toEqual(["Alfa", "Beta"]);
      expect(payBar(p)[0].segments.map((s) => [s.name, s.caption])).toEqual([["Alfa", "02/12"], ["Beta", "02/12"]]);
      expect(p.dueDate).toBe("2026-12-02");
    }
  });
  it("N12: later invoices with the same due date go by card name", () => {
    const later = (id, name) => ({ card: { id, description: name, currency: "BRL" }, focus: null, overdue: [], unpaid: [inv({ month: 12, closing_date: "2026-12-10", due_date: "2026-12-17", total_amount: "5.00" })] });
    const cards = [principal, later(7, "Zeta"), later(8, "Alfa")];
    expect(laterInvoices(cards, payableUntil(cards)).lines.map((l) => l.split(" · ")[1])).toEqual(["Alfa", "Zeta"]);
  });
  it("N10: two unpaid invoices with the same due date: the older month first", () => {
    const old = inv({ month: 10, status: "open", closing_date: "2026-10-10", due_date: "2026-12-02" });
    const nw = inv({ month: 11, status: "open", closing_date: "2026-11-10", due_date: "2026-12-02" });
    expect(focusInvoice([nw, old])).toBe(old);
  });
  it("N10 behaves like pickInvoice (the dashboard rule) on the same invoices", () => {
    const list = [principalNov, lojaNov, lojaDez, travelNov];
    const raw = list.map((i) => ({ ...i, due_date: i.dueDate }));
    expect(focusInvoice(list).dueDate).toBe(pickInvoice(raw).due_date);
    expect(focusInvoice([principalNov, travelNov]).dueDate).toBe(pickInvoice(raw.filter((r) => r !== raw[1] && r !== raw[2])).due_date);
  });
});

describe("N12 linha '+ R$ X'", () => {
  it("massa: Loja dezembro", () => {
    const p = payableUntil(all);
    expect(laterInvoices(all, p)).toEqual({ lines: ["+ R$ 529,41 · Loja · 17/12 (fatura de dezembro, ainda aberta)"], extra: null });
  });
  it("more than 2: the first 2 and '+N faturas abertas depois de DD/MM'", () => {
    const mk = (id, name, due, month) => ({ card: { id, description: name, currency: "BRL" }, focus: null, overdue: [], unpaid: [inv({ month, closing_date: "2026-12-01", due_date: due, total_amount: "10.00" })] });
    const cards = [principal, mk(11, "A", "2026-12-20", 12), mk(12, "B", "2026-12-10", 12), mk(13, "C", "2026-12-30", 12), mk(14, "D", "2026-12-08", 12)];
    const r = laterInvoices(cards, payableUntil(cards));
    expect(r.lines).toEqual([
      "+ R$ 10,00 · D · 08/12 (fatura de dezembro, ainda aberta)",
      "+ R$ 10,00 · B · 10/12 (fatura de dezembro, ainda aberta)",
    ]);
    expect(r.extra).toBe("+2 faturas abertas depois de 07/12");
  });
  it("same day as D is not later; archived is out; nothing later is empty", () => {
    const same = { card: { id: 20, description: "S", currency: "BRL" }, focus: null, overdue: [], unpaid: [inv({ due_date: "2026-12-07", total_amount: "5.00" })] };
    expect(laterInvoices([principal, same], payableUntil([principal, same]))).toEqual({ lines: [], extra: null });
  });
  it("without a payable set there is nothing to compare against", () => {
    expect(laterInvoices([], null)).toEqual({ lines: [], extra: null });
  });
});

describe("N13 barra dividida", () => {
  it("one segment per invoice, width = value / total of the same currency, by due date", () => {
    const [bar] = payBar(payableUntil(all));
    expect(bar.currency).toBe("BRL");
    expect(bar.segments.map((s) => [s.name, s.cents, s.caption])).toEqual([
      ["Loja", 31576, "vencida"], ["Travel", 116518, "02/12"], ["Principal", 163825, "07/12"],
    ]);
    expect(bar.segments[0].widthPct).toBeCloseTo((315.76 / 3119.19) * 100, 6);
    expect(bar.segments.reduce((a, s) => a + s.widthPct, 0)).toBeCloseTo(100, 6);
    expect(bar.segments[0].valueText).toBe("R$ 315,76");
    expect(bar.segments[1].color).toBe("#0F766E");
  });
  it("two currencies: one bar per currency (T115), base first", () => {
    const usd = { card: { id: 7, description: "US", currency: "USD" }, focus: inv({ status: "open", closing_date: "2026-11-10", due_date: "2026-12-03", total_amount: "312.40" }, "USD"), overdue: [], unpaid: [] };
    const bars = payBar(payableUntil([usd, loja, travel]), { base: "BRL" });
    expect(bars.map((b) => b.currency)).toEqual(["BRL", "USD"]);
    expect(bars[1].segments).toHaveLength(1);
    expect(bars[1].segments[0].widthPct).toBe(100);
  });
  it("an unknown amount makes no segment", () => {
    const unknown = { ...principal, focus: inv({ total_amount: null }) };
    const [bar] = payBar(payableUntil([unknown, travel]));
    expect(bar.segments).toHaveLength(1);
  });
  it("null in, empty out", () => {
    expect(payBar(null)).toEqual([]);
  });
});

describe("N14 próximo vencimento", () => {
  const TODAY = "2026-11-27";
  it("massa: 02/12 · Travel", () => {
    expect(nextDue(all, TODAY)).toMatchObject({ status: "ok", text: "02/12 · Travel R$ 1.165,18" });
  });
  it("overdue invoices do not count", () => {
    expect(nextDue([{ ...loja, unpaid: [lojaNov] }], TODAY)).toEqual({ status: "none", text: "Nenhum vencimento a caminho" });
  });
  it("tie on the same day", () => {
    const twin = { card: { id: 8, description: "Gêmeo", currency: "BRL" }, focus: null, overdue: [], unpaid: [inv({ status: "open", closing_date: "2026-11-10", due_date: "2026-12-02", total_amount: "10.00" })] };
    expect(nextDue([travel, twin], TODAY).text).toBe("02/12 · Travel R$ 1.165,18 · +1 cartão no mesmo dia");
  });
  it("zero total and archived are skipped; nothing at all", () => {
    const zero = { card: { id: 9, description: "Z", currency: "BRL" }, focus: null, overdue: [], unpaid: [inv({ due_date: "2026-11-30", total_amount: "0.00" })] };
    expect(nextDue([zero, principal], TODAY).text).toBe("07/12 · Principal R$ 1.638,25");
    expect(nextDue([], TODAY).status).toBe("none");
  });
  describe("nextDueParts: o N14 em campos, a regra num lugar só", () => {
    const travelUsd = { card: { id: 7, description: "Travel", currency: "USD" }, focus: null, overdue: [], unpaid: [inv({ closing_date: "2026-11-10", due_date: "2026-12-01", total_amount: "100.00" }, "USD")] };
    it("duas moedas: Travel US$ 100,00 vence antes e vem com amount em USD (nunca BRL nem texto)", () => {
      const p = nextDueParts([principal, travelUsd], TODAY);
      expect(p).toMatchObject({ status: "ok", date: "01/12", dueDate: "2026-12-01", cardName: "Travel", cardId: 7, others: 0 });
      expect(p.amount).toEqual({ amount: "100.00", currency: "USD" });
      expect(p.amountCents).toBe(10000);
    });
    it("o texto de nextDue deriva das partes (mesma data, cartão, valor e moeda)", () => {
      expect(nextDue([principal, travelUsd], TODAY)).toEqual({ status: "ok", text: "01/12 · Travel US$ 100,00" });
    });
    it("empate: others conta os cartões do mesmo dia; nenhum vencimento: status none com o texto do vazio", () => {
      const twin = { card: { id: 8, description: "Gêmeo", currency: "BRL" }, focus: null, overdue: [], unpaid: [inv({ closing_date: "2026-11-10", due_date: "2026-12-02", total_amount: "5.00" })] };
      expect(nextDueParts([travel, twin], TODAY)).toMatchObject({ date: "02/12", cardName: "Travel", others: 1, amount: { amount: "1165.18", currency: "BRL" } });
      expect(nextDueParts([], TODAY)).toEqual({ status: "none", text: "Nenhum vencimento a caminho" });
    });
  });
});

describe("N15 comprometido em parcelas", () => {
  const fi = (amount, y, m) => ({ amount, last_invoice: { year: y, month: m } });
  it("massa: R$ 5.855,92 até jul/27", () => {
    const r = committedInstallments([
      { card: principal.card, futureInstallments: fi("5622.62", 2027, 7) },
      { card: loja.card, futureInstallments: fi("233.30", 2027, 1) },
    ]);
    expect(r.text).toBe("R$ 5.855,92 até jul/27");
    expect(r.until).toEqual({ year: 2027, month: 7 });
  });
  it("archived cards, cards without installments and zero amounts are out", () => {
    const r = committedInstallments([
      { card: principal.card, futureInstallments: fi("100.00", 2027, 2) },
      { card: archived.card, futureInstallments: fi("9999.00", 2030, 1) },
      { card: travel.card, futureInstallments: null },
      { card: loja.card, futureInstallments: fi("0.00", 2029, 1) },
    ]);
    expect(r.text).toBe("R$ 100,00 até fev/27");
  });
  it("never adds two currencies", () => {
    const usd = { id: 5, description: "US", currency: "USD" };
    expect(committedInstallments([{ card: principal.card, futureInstallments: fi("10.00", 2027, 1) }, { card: usd, futureInstallments: fi("5.00", 2027, 3) }]).text).toBe("R$ 10,00 + US$ 5,00 até mar/27");
  });
  it("amount as real Money ({amount, currency}) on a card without currency (false green)", () => {
    const noCur = { id: 11, description: "Sem moeda" };
    const m = (amount, currency) => ({ amount, currency });
    expect(committedInstallments([{ card: noCur, futureInstallments: fi(m("233.30", "BRL"), 2027, 1) }]).text).toBe("R$ 233,30 até jan/27");
    expect(committedInstallments([{ card: noCur, futureInstallments: fi(m("5.00", "USD"), 2027, 3) }, { card: principal.card, futureInstallments: fi("10.00", 2027, 1) }]).text).toBe("R$ 10,00 + US$ 5,00 até mar/27");
  });
  it("nothing is null (T143); an unknown amount is flagged, not zero", () => {
    expect(committedInstallments([{ card: principal.card, futureInstallments: null }])).toBeNull();
    expect(committedInstallments([])).toBeNull();
    const r = committedInstallments([{ card: principal.card, futureInstallments: fi("10.00", 2027, 1) }, { card: loja.card, futureInstallments: fi(null, 2027, 9) }]);
    expect(r.text).toBe("R$ 10,00 · 1 cartão sem valor até jan/27");
  });
});
