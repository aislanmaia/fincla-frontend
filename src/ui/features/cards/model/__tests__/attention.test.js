import { describe, it, expect } from "vitest";
import { toInvoice as realToInvoice } from "../invoiceStatus.js";
const toInvoice = (raw, currency) => realToInvoice(raw, currency, { today: "2026-11-27" });
import { buildAttention, attentionView } from "../attention.js";

const TODAY = "2026-11-27";
const inv = (o) => toInvoice({ year: 2026, month: 11, status: "open", is_overdue: false, closing_date: "2026-11-30", due_date: "2026-12-07", total_amount: "10.00", items_count: 3, ...o }, "BRL");

const loja = {
  card: { id: 2, description: "Loja", currency: "BRL", credit_limit: 1000, used_limit: 1078.47 },
  focus: inv({ status: "open", closing_date: "2026-11-10", is_overdue: true, due_date: "2026-11-17", total_amount: "315.76" }),
  overdue: [{ month: "2026-11", due_date: "2026-11-17", amount: { amount: 315.76, currency: "BRL" }, days_overdue: 10 }],
  usage: { overdueCents: [31576], openCents: 52941, futureCents: 23330 },
  currentInvoice: { year: 2026, month: 12 },
  endingSoon: [{ description: "Tênis Nike", monthly_amount: 233.3, total_installments: 2, remaining_installments: 1, last_installment_month: "2027-01" }],
};
const travel = {
  card: { id: 3, description: "Travel", currency: "BRL", credit_limit: null, used_limit: 100 },
  focus: inv({ status: "open", closing_date: "2026-11-10", due_date: "2026-12-02", total_amount: "1165.18" }), overdue: [], endingSoon: [],
};
const principal = {
  card: { id: 1, description: "Principal", currency: "BRL", credit_limit: 8000, used_limit: 7260.87 },
  focus: inv({ total_amount: "1638.25" }), overdue: [], endingSoon: [],
};

describe("N43/N43a avisos", () => {
  const list = buildAttention([loja, travel, principal], TODAY);
  it("Urgente → Atenção → Em dia; inside a level, wallet order then the order of the sources", () => {
    expect(list.map((a) => `${a.level}|${a.cardName}|${a.text}`)).toEqual([
      "urgent|Loja|Fatura de novembro vencida",
      "attention|Travel|Fatura fechada vence em 5 dias",
      "attention|Loja|Limite a conferir",
      "attention|Travel|sem limite informado",
      "ok|Loja|Tênis Nike termina em janeiro",
    ]);
  });
  it("overdue: value, date and days", () => {
    expect(list[0]).toMatchObject({ detail: "R$ 315,76 · venceu em 17/11, há 10 dias", actions: ["Marcar como paga", "Ver fatura"], cardId: 2 });
  });
  it("closed invoice due soon", () => {
    expect(list[1]).toMatchObject({ detail: "R$ 1.165,18 · vence em 02/12", actions: ["Marcar como paga", "Ver fatura"] });
  });
  it("limit to check: facts and composition", () => {
    expect(list[2]).toMatchObject({ detail: "Lançamentos passam R$ 78,47 do limite cadastrado", actions: ["Editar limite"] });
    expect(list[2].facts).toEqual([
      { label: "Limite cadastrado", value: "R$ 1.000,00" },
      { label: "Lançamentos que ocupam o limite", value: "R$ 1.078,47" },
      // A composição vem em linhas "rótulo · valor", uma por parte, nunca numa frase só.
      { label: "Fatura vencida", value: "R$ 315,76", group: "De onde vem o uso" },
      { label: "Fatura aberta", value: "R$ 529,41", group: "De onde vem o uso" },
      { label: "Parcelas das próximas faturas", value: "R$ 233,30", group: "De onde vem o uso" },
    ]);
  });
  it("without the composition inputs the composition fact is not invented", () => {
    const noUsage = buildAttention([{ ...loja, usage: undefined, overdue: [], endingSoon: [] }], TODAY).find((a) => a.text === "Limite a conferir");
    expect(noUsage.facts.map((f) => f.label)).toEqual(["Limite cadastrado", "Lançamentos que ocupam o limite"]);
  });
  it("no limit: asks to inform it", () => {
    expect(list[3]).toMatchObject({ actions: ["Informar limite"], separator: false });
  });
  it("ending soon: remaining_installments does NOT count the current one (BE-11): n = total − R, falta = R", () => {
    expect(list[4].detail).toBe("parcela 1/2 · falta 1 de R$ 233,30");
    const more = buildAttention([{ ...principal, currentInvoice: { year: 2026, month: 11 }, endingSoon: [{ description: "Sofá", monthly_amount: 100, total_installments: 10, remaining_installments: 3, last_installment_month: "2027-02" }] }], TODAY);
    expect(more[0].detail).toBe("parcela 7/10 · faltam 3");
    const gab = (desc, total, r) => buildAttention([{ ...principal, currentInvoice: { year: 2026, month: 11 }, endingSoon: [{ description: desc, monthly_amount: 100, total_installments: total, remaining_installments: r }] }], TODAY)[0];
    expect(gab("Notebook", 10, 7).detail).toBe("parcela 3/10 · faltam 7");
    expect(gab("Moto", 10, 3)).toMatchObject({ detail: "parcela 7/10 · faltam 3", text: "Moto termina em fevereiro" });
    expect(gab("Fim", 10, 0)).toMatchObject({ detail: "parcela 10/10 · última", text: "Fim termina em novembro" });
    const last = buildAttention([{ ...principal, currentInvoice: { year: 2026, month: 11 }, endingSoon: [{ description: "Sofá", monthly_amount: 100, total_installments: 10, remaining_installments: 0, last_installment_month: "2027-02" }] }], TODAY);
    expect(last[0].detail).toBe("parcela 10/10 · última");
  });
  it("'termina em' is the invoice of the last installment (N3), never the month the wire gives", () => {
    const wire = { description: "Sofá", monthly_amount: 100, total_installments: 10, remaining_installments: 3, last_installment_month: "2027-01" };
    // current installment 7/10 sits on nov/26; 3 to go → the last one is on feb/27, not janeiro
    const a = buildAttention([{ ...principal, currentInvoice: { year: 2026, month: 11 }, endingSoon: [wire] }], TODAY)[0];
    expect(a.text).toBe("Sofá termina em fevereiro");
    // the series inventory wins over the count (a moved installment)
    const inventory = [{ invoice: { year: 2026, month: 11 }, installments: [{ series_id: "s1" }] }, { invoice: { year: 2027, month: 5 }, installments: [{ series_id: "s1" }] }];
    const b = buildAttention([{ ...principal, currentInvoice: { year: 2026, month: 11 }, byInvoice: inventory, endingSoon: [{ ...wire, series_id: "s1" }] }], TODAY)[0];
    expect(b.text).toBe("Sofá termina em maio");
  });
  it("without the current invoice the month is unknown: the alert is not invented", () => {
    expect(buildAttention([{ ...principal, endingSoon: [{ description: "Sofá", monthly_amount: 1, total_installments: 10, remaining_installments: 4 }] }], TODAY)).toEqual([]);
  });
  it("closed invoice: only up to 7 days; due today; overdue closed is not 'due soon'; open never", () => {
    const at = (due, extra = {}) => buildAttention([{ card: principal.card, focus: inv({ status: "open", closing_date: "2026-11-10", due_date: due, total_amount: "5.00", ...extra }), overdue: [], endingSoon: [] }], TODAY)
      .filter((a) => a.text.startsWith("Fatura fechada"));
    expect(at("2026-12-04")).toHaveLength(1);
    expect(at("2026-12-05")).toHaveLength(0);
    expect(at("2026-11-27")[0].text).toBe("Fatura fechada vence hoje");
    expect(at("2026-11-28")[0].text).toBe("Fatura fechada vence em 1 dia");
    expect(at("2026-12-02", { total_amount: "0.00" })).toHaveLength(0);
    expect(at("2026-12-02", { is_overdue: true })).toHaveLength(0);
    expect(buildAttention([{ card: principal.card, focus: inv({ due_date: "2026-11-28" }), overdue: [], endingSoon: [] }], TODAY)).toEqual([]);
  });
  it("a limit that is ok or unknown raises nothing", () => {
    expect(buildAttention([principal], TODAY)).toEqual([]);
    expect(buildAttention([{ ...principal, card: { ...principal.card, used_limit: null } }], TODAY)).toEqual([]);
  });
  it("only active cards", () => {
    expect(buildAttention([{ ...loja, card: { ...loja.card, archived_at: "2026-01-01" } }], TODAY)).toEqual([]);
  });
  it("overdue amount null shows a dash, not zero", () => {
    const a = buildAttention([{ ...principal, overdue: [{ month: "2026-10", due_date: "2026-11-07", amount: null, days_overdue: 1 }] }], TODAY)[0];
    expect(a.detail).toBe("— · venceu em 07/11, há 1 dia");
  });
  it("stable ids", () => {
    expect(new Set(list.map((a) => a.id)).size).toBe(list.length);
  });
});

describe("N43 card de avisos", () => {
  const list = buildAttention([loja, travel, principal], TODAY);
  it("desktop: 3 + 'Ver todos (N)' and the footer counts what is hidden", () => {
    const v = attentionView(list, { isMobile: false });
    expect(v.shown).toHaveLength(3);
    expect(v.seeAllLabel).toBe("Ver todos (5)");
    expect(v.footer).toBe("+1 aviso de atenção · 1 em dia");
  });
  it("mobile: 2", () => {
    const v = attentionView(list, { isMobile: true });
    expect(v.shown.map((a) => a.text)).toEqual(["Fatura de novembro vencida", "Fatura fechada vence em 5 dias"]);
    expect(v.seeAllLabel).toBe("Ver todos (5)");
    expect(v.footer).toBe("+2 avisos de atenção · 1 em dia");
  });
  it("urgent notices hidden are counted too", () => {
    const urgent = (n) => Array.from({ length: n }, (_, i) => ({ level: "urgent", id: `u${i}`, text: `u${i}` }));
    const v = attentionView([...urgent(4), ...list.filter((a) => a.level !== "urgent")], { isMobile: false });
    expect(v.footer).toBe("+1 aviso urgente · +3 avisos de atenção · 1 em dia");
  });
  it("everything fits: no 'Ver todos', no footer", () => {
    expect(attentionView(list.slice(0, 3), { isMobile: false })).toMatchObject({ seeAllLabel: null, footer: null });
  });
  it("nothing", () => {
    expect(attentionView([], {})).toMatchObject({ shown: [], total: 0, seeAllLabel: null, footer: null });
  });
});
