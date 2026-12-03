import { describe, expect, it } from "vitest";

import { fmtCents } from "../../cards/model/format.js";
import { ledgerScope, weeksScope, withCategory, withWeek } from "../cardTransactionsModel.js";
import { NO_FILTERS, clearClickFilters, clickFilterCount, createFilterHistory, pushFilters, redoFilters, toggleCategory, toggleWeek, undoFilters } from "../ledgerHistory.js";
import { lastInstallmentLabel, listSections, rowStatusText, selectionLine, sumByCurrency, sumText, trackMoves } from "../ledgerModel.js";

const row = (id, o = {}) => ({ id, type: "expense", description: `Compra ${id}`, value: 10, value_currency: "BRL", date: "2026-11-05", ...o });
const parcel = (id, n, total, value, o = {}) => row(id, { value, installment_info: [{ installment_number: n, total_installments: total, amount: value, due_date: "2026-12-07" }], invoice: { id: 111, year: 2026, month: 11 }, ...o });

describe("N33: Status da linha", () => {
  it("vazio na linha comum e nunca 'A pagar' nem 'Paga' (a linha pode vir pendente ou paga)", () => {
    expect(rowStatusText(row(1, { status: "confirmed" }))).toBe("");
    expect(rowStatusText(row(2, { status: "paid" }))).toBe("");
  });
  it("estorno parcial × total, tipo estorno, e valor do estorno desconhecido não inventa selo", () => {
    expect(rowStatusText(row(1, { value: 100, refunds_summary: { count: 1, total_value: 40 } }))).toBe("Estorno parcial");
    expect(rowStatusText(row(2, { value: 100, refunds_summary: { count: 1, total_value: 100 } }))).toBe("Estornada");
    expect(rowStatusText(row(3, { type: "refund" }))).toBe("Estorno");
    expect(rowStatusText(row(4, { value: 100, refunds_summary: { count: 1, total_value: null } }))).toBe("");
  });
  it("'Movida para {mês}' só quando a sessão viu a linha em outra fatura", () => {
    expect(rowStatusText(row(1), 12)).toBe("Movida para dezembro");
    const first = trackMoves(new Map(), [parcel(1, 3, 10, 489.9)]);
    expect(first.moved).toEqual({});
    const after = trackMoves(first.seen, [parcel(1, 3, 10, 489.9, { invoice: { id: 112, year: 2026, month: 12 } })]);
    expect(after.moved).toEqual({ 1: 12 });
    expect(trackMoves(after.seen, [parcel(1, 3, 10, 489.9)]).moved).toEqual({});
  });
});

describe("N9/D65: soma por moeda", () => {
  const format = fmtCents;
  it("a seleção soma por moeda e nunca junta moedas", () => {
    const rows = [row(1, { value: 50.97 }), row(2, { value: 82.97 }), row(3, { value: 5, value_currency: "USD" })];
    expect(selectionLine(rows, [1, 2], "BRL", format).text).toBe("2 selecionados · R$ 133,94");
    expect(selectionLine(rows, [1, 3], "BRL", format).text).toBe("2 selecionados · R$ 50,97 + US$ 5,00");
    expect(selectionLine(rows, [2], "BRL", format).text).toBe("1 selecionado · R$ 82,97");
  });
  it("estorno abate; valor ausente fica fora da soma e é dito, nunca vira zero", () => {
    const rows = [row(1, { value: 100 }), row(2, { type: "refund", value: 30 }), row(3, { value: null })];
    const sum = sumByCurrency(rows, "BRL");
    expect(sum).toEqual({ slices: [{ currency: "BRL", cents: 7000 }], unknown: 1 });
    expect(sumText(sum, format)).toBe("R$ 70,00 · 1 sem valor");
    expect(sumText(sumByCurrency([row(4, { value: null })], "BRL"), format)).toBe("—");
  });
});

describe("N32: grupo 'Parcelas desta fatura' e dias", () => {
  const rows = [row(1, { date: "2026-11-27" }), parcel(2, 3, 10, 489.9), row(3, { date: "2026-11-27" }), parcel(4, 4, 12, 274.17), row(5, { date: "2026-11-19" })];
  it("com UMA fatura e sem busca, as parcelas saem para o grupo próprio e o resto agrupa por dia", () => {
    const s = listSections({ rows, singleInvoice: true, searching: false, byDay: true });
    expect(s.parcels.map((r) => r.id)).toEqual([2, 4]);
    expect(s.days.map((d) => [d.key, d.rows.map((r) => r.id)])).toEqual([["2026-11-27", [1, 3]], ["2026-11-19", [5]]]);
  });
  it("com busca (ou várias faturas) o grupo some: as parcelas ficam na lista (T123)", () => {
    expect(listSections({ rows, singleInvoice: true, searching: true, byDay: false }).parcels).toEqual([]);
    expect(listSections({ rows, singleInvoice: false, searching: false, byDay: false }).rest).toHaveLength(5);
  });
  it("lista contínua não tem dias", () => {
    expect(listSections({ rows, singleInvoice: true, searching: false, byDay: false }).days).toBeNull();
  });
});

describe("D59: fim previsto é a FATURA da última parcela", () => {
  it("fatura nov/26 3/10 → jun/27 (não o vencimento); à vista e sem fatura → '—'", () => {
    expect(lastInstallmentLabel(parcel(1, 3, 10, 489.9))).toBe("jun/27");
    expect(lastInstallmentLabel(row(2))).toBe("—");
    expect(lastInstallmentLabel(parcel(3, 3, 10, 1, { invoice: null }))).toBe("—");
  });
});

describe("N34/N31: pedidos do recorte", () => {
  const base = { organizationId: "org-1", cardId: 1, invoiceId: 111 };
  it("sem busca: a fatura; com busca: todas as faturas (o chip fica, a fatura sai do pedido)", () => {
    expect(ledgerScope(base)).toEqual({ organization_id: "org-1", credit_card_id: 1, invoice_id: 111 });
    expect(ledgerScope({ ...base, search: "Drogasil" })).toEqual({ organization_id: "org-1", credit_card_id: 1, description: "Drogasil" });
  });
  it("exceção do 'Mudou': a busca fica restrita à fatura de origem", () => {
    expect(ledgerScope({ ...base, search: "Netflix", restrictToInvoice: true })).toEqual({ organization_id: "org-1", credit_card_id: 1, invoice_id: 111, description: "Netflix" });
  });
  it("categoria e semana somam; semana só pede compras avulsas dentro das datas", () => {
    const params = withWeek(withCategory(ledgerScope(base), "cat-food"), { from: "2026-11-02", to: "2026-11-08" });
    expect(params).toMatchObject({ invoice_id: 111, category: "cat-food", date_start: "2026-11-02", date_end: "2026-11-08", commitment_kind: "one_off" });
    expect(weeksScope(ledgerScope(base))).toMatchObject({ invoice_id: 111, commitment_kind: "one_off", include_breakdown: true });
  });
});

describe("N35: clicar filtra, clicar de novo tira, ↶ e ↷", () => {
  const week = { from: "2026-11-02", to: "2026-11-08" };
  it("categoria E semana somam; clicar de novo tira só aquela", () => {
    let f = toggleCategory(NO_FILTERS, "cat-food");
    f = toggleWeek(f, week);
    expect(f).toEqual({ categoryId: "cat-food", week, last: "week" });
    expect(clickFilterCount(f)).toBe(2);
    expect(toggleCategory(f, "cat-food")).toEqual({ categoryId: null, week, last: null });
    expect(toggleWeek(f, { ...week })).toEqual({ categoryId: "cat-food", week: null, last: null });
  });
  it("a pilha: ↶ volta um passo, ↷ refaz, e um passo novo esvazia o refazer", () => {
    let h = createFilterHistory();
    h = pushFilters(h, toggleCategory(h.present, "cat-food"));
    h = pushFilters(h, toggleWeek(h.present, week));
    h = undoFilters(h);
    expect(h.present).toEqual({ categoryId: "cat-food", week: null, last: "category" });
    expect(h.future).toHaveLength(1);
    expect(redoFilters(h).present.week).toEqual(week);
    h = undoFilters(h);
    h = pushFilters(h, toggleCategory(h.present, "cat-trans"));
    expect(h.future).toEqual([]);
    expect(redoFilters(h)).toBe(h);
  });
  it("'Limpar' tira tudo num passo (e ↶ traz de volta); sem passo para desfazer não muda nada", () => {
    let h = createFilterHistory();
    expect(undoFilters(h)).toBe(h);
    h = pushFilters(h, toggleWeek(toggleCategory(h.present, "cat-food"), week));
    h = pushFilters(h, clearClickFilters());
    expect(h.present).toEqual(NO_FILTERS);
    expect(undoFilters(h).present.categoryId).toBe("cat-food");
  });
});
