import { describe, it, expect } from "vitest";
import { toInvoice as realToInvoice } from "../invoiceStatus.js";
const toInvoice = (raw, currency) => realToInvoice(raw, currency, { today: "2026-11-27" });
import { invoiceMenuItems, ledgerMenuItems, commitmentsMenuItems, cardSettingsItems } from "../menus.js";

const TODAY = "2026-11-27";
const raw = (o) => ({ year: 2026, month: 11, status: "open", closing_date: "2026-11-30", due_date: "2026-12-07", total_amount: "100.00", items_count: 2, ...o });
const INV = {
  aberta: toInvoice(raw({}), "BRL"),
  fechada: toInvoice(raw({ status: "open", closing_date: "2026-11-10", due_date: "2026-12-02" }), "BRL"),
  vencida: toInvoice(raw({ status: "open", closing_date: "2026-11-10", is_overdue: true, days_overdue: 10, due_date: "2026-11-17" }), "BRL"),
  paga: toInvoice(raw({ status: "paid", paid_date: "2026-11-07" }), "BRL"),
};
const ids = (sections) => sections.map((s) => s.items.map((i) => i.id));
const labels = (sections) => sections.flatMap((s) => s.items.map((i) => i.label));
const menu = (sit, o = {}) => invoiceMenuItems({ invoice: INV[sit], today: TODAY, role: "owner", ...o });

describe("MN.01 ⋯ da aba Faturas", () => {
  it("fechada (prancha): Marcar como paga, Conciliar…, Exportar fatura, Anotação; Faturas; Ajustes", () => {
    const m = menu("fechada");
    expect(m.map((s) => s.title)).toEqual(["Fatura de novembro · fechada", "Faturas", null]);
    expect(labels(m)).toEqual([
      "Marcar como paga", "Conciliar com a fatura do banco", "Exportar fatura", "Anotação da fatura",
      "Lançar compra", "Lançar estorno", "Ver todas as faturas",
      "Ajustes do cartão",
    ]);
    expect(m[2].items[0]).toMatchObject({ id: "settings", next: "settings" });
  });
  it("vencida: same as fechada, title says vencida", () => {
    expect(menu("vencida")[0].title).toBe("Fatura de novembro · vencida");
    expect(ids(menu("vencida"))[0]).toEqual(["mark-paid", "reconcile", "export-invoice", "invoice-note"]);
  });
  it("aberta: no Marcar como paga; Conferir still there", () => {
    expect(menu("aberta")[0].title).toBe("Fatura de novembro · aberta");
    expect(ids(menu("aberta"))[0]).toEqual(["reconcile", "export-invoice", "invoice-note"]);
  });
  it("paga: Desfazer pagamento in the place of Marcar como paga", () => {
    expect(menu("paga")[0].title).toBe("Fatura de novembro · paga");
    expect(ids(menu("paga"))[0]).toEqual(["undo-payment", "reconcile", "export-invoice", "invoice-note"]);
  });
  it("'Conciliar novamente' after the first reconciliation, in any situation", () => {
    const rec = { import_id: 1, concluded_at: "2026-11-26T15:00:00Z", final_difference: { amount: "0.00", currency: "BRL" } };
    for (const sit of ["aberta", "fechada", "vencida", "paga"]) {
      expect(labels(menu(sit, { lastReconciliation: rec }))).toContain("Conciliar novamente");
      expect(labels(menu(sit, { lastReconciliation: rec }))).not.toContain("Conciliar com a fatura do banco");
    }
  });
  it("a member (no permission) or a plan without the feature has no 'Conciliar…'", () => {
    for (const sit of ["aberta", "fechada", "vencida", "paga"]) {
      expect(labels(menu(sit, { role: "member" })).some((l) => l.startsWith("Concilia"))).toBe(false);
      expect(labels(menu(sit, { hasBulkImport: false })).some((l) => l.startsWith("Concilia"))).toBe(false);
    }
    expect(ids(menu("fechada", { role: "member" }))[0]).toEqual(["mark-paid", "export-invoice", "invoice-note"]);
    expect(labels(menu("fechada", { role: "consultant" }))).toContain("Conciliar com a fatura do banco");
  });
  it("closed with total <= 0 has no Marcar como paga", () => {
    const zero = toInvoice(raw({ status: "open", closing_date: "2026-11-10", total_amount: "0.00" }), "BRL");
    expect(ids(menu("fechada", { invoice: zero }))[0]).not.toContain("mark-paid");
  });
  it("arquivado: only Exportar fatura, Ver todas as faturas and Ajustes do cartão", () => {
    for (const sit of ["aberta", "fechada", "vencida", "paga"]) {
      expect(labels(menu(sit, { archived: true }))).toEqual(["Exportar fatura", "Ver todas as faturas", "Ajustes do cartão"]);
    }
  });
});

describe("MN.02 ⋯ da aba Extrato", () => {
  it("arquivado: sem ações de mudança (só exportar e exibir)", () => {
    expect(labels(ledgerMenuItems({ isMobile: false, archived: true }))).toEqual(["Exportar lançamentos", "Exibição", "Ajustes do cartão"]);
    expect(labels(ledgerMenuItems({ isMobile: true, archived: true }))).toEqual(["Exportar lançamentos", "Exibição", "Ajustes do cartão"]);
  });
  it("computador: sem Assistente", () => {
    const m = ledgerMenuItems({ isMobile: false });
    expect(labels(m)).toEqual(["Lançar compra", "Selecionar lançamentos", "Exportar lançamentos", "Exibição", "Ajustes do cartão"]);
    expect(m).toHaveLength(2);
  });
  it("celular: Assistente depois de Exibição", () => {
    expect(labels(ledgerMenuItems({ isMobile: true }))).toEqual(["Lançar compra", "Selecionar lançamentos", "Exportar lançamentos", "Exibição", "Assistente", "Ajustes do cartão"]);
  });
});

describe("MN.03 ⋯ da aba Compromissos", () => {
  it("arquivado: sem 'Adicionar assinatura'", () => {
    expect(labels(commitmentsMenuItems({ archived: true }))).toEqual(["Período do gráfico", "Ver todas as recorrências", "Ajustes do cartão"]);
  });
  it("itens e divisor", () => {
    const m = commitmentsMenuItems();
    expect(labels(m)).toEqual(["Adicionar assinatura", "Período do gráfico", "Ver todas as recorrências", "Ajustes do cartão"]);
    expect(m).toHaveLength(2);
    expect(m[1].items[0].next).toBe("settings");
  });
});

describe("AJ.01 Ajustes do cartão", () => {
  const card = { description: "Principal", last4: "4821", credit_limit: 8000 };
  it("ativo: 5 itens, Arquivar em vermelho, cada um com ›", () => {
    const s = cardSettingsItems({ card });
    expect(s.title).toBe("Ajustes do cartão");
    expect(s.subtitle).toBe("Principal ••4821 · vale para todas as faturas");
    expect(s.items.map((i) => i.label)).toEqual(["Editar cartão", "Alterar limite", "Anotações do cartão", "Exportar lançamentos do cartão", "Arquivar cartão"]);
    expect(s.items.map((i) => i.tone ?? null)).toEqual([null, null, null, null, "danger"]);
    expect(s.items.every((i) => i.chevron)).toBe(true);
  });
  it("sem limite: 'Informar limite'", () => {
    expect(cardSettingsItems({ card: { ...card, credit_limit: null } }).items[1].label).toBe("Informar limite");
    expect(cardSettingsItems({ card: { ...card, credit_limit: 0 } }).items[1].label).toBe("Informar limite");
  });
  it("arquivado: só Exportar e Desarquivar", () => {
    expect(cardSettingsItems({ card, archived: true }).items.map((i) => [i.id, i.label])).toEqual([["export", "Exportar lançamentos do cartão"], ["unarchive", "Desarquivar"]]);
  });
  it("o papel não muda os itens (só o conferir é travado por papel)", () => {
    expect(cardSettingsItems({ card, role: "member" }).items).toHaveLength(5);
    expect(cardSettingsItems({ card, role: "consultant" }).items).toHaveLength(5);
  });
});
