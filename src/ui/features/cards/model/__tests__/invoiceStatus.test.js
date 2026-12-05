import { describe, it, expect } from "vitest";
import {
  toInvoice as realToInvoice, invoiceSituation, cycleBar, cycleMarkers, cycleText, markPaidAvailability, reconciliationState,
  canConferir, showCloseNotice, invoiceActions,
} from "../invoiceStatus.js";

const TODAY = "2026-11-27"; // data da massa
const toInvoice = (raw, currency) => realToInvoice(raw, currency, { today: TODAY });
const raw = (o) => ({ year: 2026, month: 11, status: "open", is_overdue: false, days_overdue: 0, closing_date: "2026-11-30", due_date: "2026-12-07", paid_date: null, total_amount: "1638.25", items_count: 9, ...o });
const principalNov = toInvoice(raw({}), "BRL");
const travelNov = toInvoice(raw({ status: "open", closing_date: "2026-11-10", closing_date: "2026-11-10", due_date: "2026-12-02", total_amount: "1165.18" }), "BRL");
const lojaNov = toInvoice(raw({ status: "open", closing_date: "2026-11-10", is_overdue: true, days_overdue: 10, closing_date: "2026-11-10", due_date: "2026-11-17", total_amount: "315.76" }), "BRL");
const principalOut = toInvoice(raw({ month: 10, status: "paid", closing_date: "2026-10-30", due_date: "2026-11-07", paid_date: "2026-11-07", total_amount: "1164.30" }), "BRL");

describe("toInvoice", () => {
  it("normalizes the wire shape into cents and the card currency", () => {
    expect(principalNov).toMatchObject({ year: 2026, month: 11, status: "open", isOverdue: false, totalCents: 163825, currency: "BRL", closingDate: "2026-11-30", dueDate: "2026-12-07" });
  });
  it("by_invoice 'overdue' is the same situation as closed + is_overdue", () => {
    expect(toInvoice({ invoice: { year: 2026, month: 11 }, status: "overdue" }, "BRL")).toMatchObject({ year: 2026, month: 11, status: "closed", isOverdue: true });
  });
  it("accepts the 'YYYY-MM' month and canonical money with its own currency", () => {
    const i = toInvoice({ month: "2026-11", status: "closed", total_amount: { amount: "10.00", currency: "USD" } }, "BRL");
    expect(i).toMatchObject({ year: 2026, month: 11, totalCents: 1000, currency: "USD" });
  });
  it("a missing total stays null, never 0", () => {
    expect(toInvoice(raw({ total_amount: null }), "BRL").totalCents).toBeNull();
  });
});

describe("situação derivada (o backend grava status 'open' até pagar)", () => {
  const real = (o) => realToInvoice(raw(o), "BRL", { today: TODAY });
  it("paid / vencida (is_overdue) / fechada (closing_date < hoje) / aberta", () => {
    expect(real({ status: "paid", paid_date: "2026-11-07" }).status).toBe("paid");
    expect(real({ status: "open", is_overdue: true, closing_date: "2026-11-10", due_date: "2026-11-17" })).toMatchObject({ status: "closed", isOverdue: true });
    expect(real({ status: "open", closing_date: "2026-11-10" })).toMatchObject({ status: "closed", isOverdue: false });
    expect(real({ status: "open", closing_date: "2026-11-27" }).status).toBe("closed"); // hoje = dia do fechamento: já fechou (backend: closing_date <= hoje)
    expect(real({ status: "open", closing_date: "2026-11-28" }).status).toBe("open");
    expect(real({ status: "open", closing_date: "2026-11-30" }).status).toBe("open");
  });
  it("closing date after today stays open; without today the wire status is kept", () => {
    expect(realToInvoice(raw({ status: "open", closing_date: "2026-11-10" }), "BRL").status).toBe("open");
    expect(realToInvoice(raw({ status: "closed" }), "BRL").status).toBe("closed");
  });
  it("is_overdue wins even with a future closing date missing", () => {
    expect(real({ status: "open", is_overdue: true, closing_date: null })).toMatchObject({ status: "closed", isOverdue: true });
  });
  it("labels come out right from the real format", () => {
    expect(invoiceSituation(real({ status: "open", closing_date: "2026-11-10", due_date: "2026-12-02" }), TODAY).label).toBe("Fechada · vence em 5 dias");
    expect(invoiceSituation(real({ status: "open", is_overdue: true, days_overdue: 10, closing_date: "2026-11-10", due_date: "2026-11-17" }), TODAY).label).toBe("Vencida há 10 dias");
  });
});

describe("toInvoice com o formato de /overdue-invoices", () => {
  const item = { credit_card_id: 2, card_name: "Loja", invoice_id: 9, month: "2026-11", due_date: "2026-11-17", amount: { amount: 315.76, currency: "BRL" }, days_overdue: 10 };
  it("amount is the total; no status means overdue (the endpoint only lists overdue ones)", () => {
    expect(realToInvoice(item, null, { today: TODAY })).toMatchObject({ year: 2026, month: 11, status: "closed", isOverdue: true, daysOverdue: 10, totalCents: 31576, currency: "BRL", dueDate: "2026-11-17" });
  });
  it("amount null stays unknown", () => {
    expect(realToInvoice({ ...item, amount: null }, "BRL", { today: TODAY }).totalCents).toBeNull();
  });
});

describe("N16 situação", () => {
  it("massa", () => {
    expect(invoiceSituation(principalNov, TODAY)).toMatchObject({ kind: "open", label: "Aberta · fecha em 3 dias" });
    expect(invoiceSituation(lojaNov, TODAY)).toMatchObject({ kind: "overdue", label: "Vencida há 10 dias" });
    expect(invoiceSituation(travelNov, TODAY)).toMatchObject({ kind: "closed", label: "Fechada · vence em 5 dias" });
  });
  it("paid shows when it was paid", () => {
    expect(invoiceSituation(principalOut, TODAY)).toMatchObject({ kind: "paid", label: "Paga", paidLabel: "paga em 07/11" });
  });
  it("singular and zero", () => {
    expect(invoiceSituation(toInvoice(raw({ status: "open", closing_date: "2026-11-10", is_overdue: true, days_overdue: 1 }), "BRL"), TODAY).label).toBe("Vencida há 1 dia");
    expect(invoiceSituation(toInvoice(raw({ status: "open", closing_date: "2026-11-10", due_date: "2026-11-28" }), "BRL"), TODAY).label).toBe("Fechada · vence em 1 dia");
    expect(invoiceSituation(toInvoice(raw({ status: "open", closing_date: "2026-11-10", due_date: "2026-11-27" }), "BRL"), TODAY).label).toBe("Fechada · vence hoje");
    expect(invoiceSituation(toInvoice(raw({ closing_date: "2026-11-28" }), "BRL"), TODAY).label).toBe("Aberta · fecha em 1 dia");
    // hoje = dia do fechamento: já fechou (a compra de hoje vai para a seguinte), como no backend
    expect(invoiceSituation(toInvoice(raw({ closing_date: "2026-11-27" }), "BRL"), TODAY).label).toBe("Fechada · vence em 10 dias");
  });
  it("overdue days come from the BE, not from the dates", () => {
    expect(invoiceSituation(toInvoice(raw({ status: "open", closing_date: "2026-11-10", is_overdue: true, days_overdue: 4, due_date: "2026-11-17" }), "BRL"), TODAY).label).toBe("Vencida há 4 dias");
  });
  it("open without any item", () => {
    expect(invoiceSituation(toInvoice(raw({ items_count: 0, total_amount: "0.00" }), "BRL"), TODAY)).toMatchObject({ kind: "empty", label: "Sem compras neste ciclo" });
  });
  it("closed with total <= 0 is 'Sem valor a pagar'", () => {
    expect(invoiceSituation(toInvoice(raw({ status: "open", closing_date: "2026-11-10", total_amount: "0.00" }), "BRL"), TODAY)).toMatchObject({ kind: "no-value", label: "Sem valor a pagar" });
    expect(invoiceSituation(toInvoice(raw({ status: "open", closing_date: "2026-11-10", total_amount: "-5.00" }), "BRL"), TODAY).label).toBe("Sem valor a pagar");
  });
  it("closed with unknown total keeps the date label (null is not <= 0)", () => {
    expect(invoiceSituation(toInvoice(raw({ status: "open", closing_date: "2026-11-10", total_amount: null }), "BRL"), TODAY).label).toBe("Fechada · vence em 10 dias");
  });
  it("open without a closing date is just 'Aberta'", () => {
    expect(invoiceSituation(toInvoice(raw({ closing_date: null }), "BRL"), TODAY).label).toBe("Aberta");
  });
});

describe("N17/N18 barra e ciclo", () => {
  const pace = { cycleStart: "2026-10-31", cycleEnd: "2026-11-30" };
  it("dia 28 de 31 = 90%", () => {
    expect(cycleBar(principalNov, pace, TODAY)).toEqual({ percent: 90, labels: ["abriu 31/10", "hoje · dia 28 de 31", "fecha 30/11"] });
  });
  it("day is clamped to the cycle", () => {
    expect(cycleBar(principalNov, pace, "2026-10-30").percent).toBe(3);
    // o ciclo da API termina um dia ANTES do fechamento: a barra diz "fecha {closing_date}", como os marcos do cartão
    expect(cycleBar(principalNov, { cycleStart: "2026-10-30", cycleEnd: "2026-11-29" }, TODAY).labels[2]).toBe("fecha 30/11");
    expect(cycleBar(principalNov, pace, "2026-12-05").percent).toBe(100);
  });
  it("closed/overdue: ciclo encerrado, vence/venceu", () => {
    expect(cycleBar(travelNov, pace, TODAY).labels).toEqual(["ciclo encerrado", "vence 02/12"]);
    expect(cycleBar(lojaNov, pace, TODAY).labels).toEqual(["ciclo encerrado", "venceu 17/11"]);
  });
  it("paid turns the line into 'Paga em DD/MM · R$ total'", () => {
    expect(cycleBar(principalOut, pace, TODAY)).toEqual({ paidLine: "Paga em 07/11 · R$ 1.164,30" });
  });
  it("without the pace there is no bar", () => {
    expect(cycleBar(principalNov, null, TODAY)).toEqual({ percent: null, labels: null });
  });
  it("3 markers inside the card; no 'Paga'; no cycle marker without the pace", () => {
    expect(cycleMarkers(principalNov, pace)).toEqual({ items: ["Ciclo 31/10–30/11", "Fecha 30/11", "Vence 07/12"] });
    expect(cycleMarkers(principalNov, null)).toEqual({ items: ["Fecha 30/11", "Vence 07/12"] });
    expect(cycleMarkers(principalOut, pace)).toEqual({ paidLine: "Paga em 07/11 · R$ 1.164,30" });
  });
  it("N18 text", () => {
    expect(cycleText("2026-10-31", "2026-11-30")).toBe("31/10 a 30/11");
    expect(cycleText(null, "2026-11-30")).toBeNull();
  });
});

describe("paga sem a data de pagamento: nunca 'Paga em —'", () => {
  const paidNoDate = toInvoice(raw({ month: 10, status: "paid", closing_date: "2026-10-30", due_date: "2026-11-07", paid_date: null, total_amount: "1164.30" }), "BRL");
  it("a linha do ciclo e a dica do 'Marcar como paga' dizem só 'Paga'", () => {
    expect(cycleBar(paidNoDate, null, TODAY)).toEqual({ paidLine: "Paga · R$ 1.164,30" });
    expect(markPaidAvailability(paidNoDate, {})).toEqual({ available: false, hint: "Paga" });
  });
});

describe("N19 marcar como paga", () => {
  it("only closed or overdue, unpaid, with value", () => {
    expect(markPaidAvailability(lojaNov).available).toBe(true);
    expect(markPaidAvailability(travelNov).available).toBe(true);
    expect(markPaidAvailability(principalNov, { today: TODAY })).toEqual({ available: false, hint: "fecha em 3 dias" });
    expect(markPaidAvailability(principalNov)).toEqual({ available: false, hint: null });
    expect(markPaidAvailability(principalOut, {})).toEqual({ available: false, hint: "Paga em 07/11" });
  });
  it("closed with total <= 0 has no button; archived never", () => {
    expect(markPaidAvailability(toInvoice(raw({ status: "open", closing_date: "2026-11-10", total_amount: "0.00" }), "BRL")).available).toBe(false);
    expect(markPaidAvailability(lojaNov, { archived: true }).available).toBe(false);
  });
});

describe("N65 situação da conferência", () => {
  const at = "2026-11-26T15:00:00Z";
  it("nunca / ok / diferenca / sem-valor", () => {
    expect(reconciliationState(null).kind).toBe("nunca");
    expect(reconciliationState({ concluded_at: at, final_difference: { amount: "0.00", currency: "BRL" } })).toMatchObject({ kind: "ok", text: "✓ Conciliada com a fatura do banco em 26/11" });
    expect(reconciliationState({ concluded_at: at, final_difference: null })).toMatchObject({ kind: "sem-valor", text: "Conciliada com a fatura do banco em 26/11" });
    expect(reconciliationState({ concluded_at: at, final_difference: { amount: "-12.30", currency: "BRL" } }, "BRL")).toMatchObject({
      kind: "diferenca", differenceCents: 1230, text: "⚠ Diferença de R$ 12,30 com a fatura do banco · conciliada em 26/11", actionLabel: "Ver diferença",
    });
  });
  it("one cent of difference is a difference; 0.00 is ok", () => {
    expect(reconciliationState({ concluded_at: at, final_difference: "0.01" }, "BRL").kind).toBe("diferenca");
    expect(reconciliationState({ concluded_at: at, final_difference: 0 }, "BRL").kind).toBe("ok");
  });
  it("uses the money's own currency", () => {
    expect(reconciliationState({ concluded_at: at, final_difference: { amount: "3.00", currency: "USD" } }, "BRL").text).toContain("US$ 3,00");
  });
});

describe("canConferir com papel ausente ou desconhecido", () => {
  it("undefined, null, viewer and empty are never allowed", () => {
    for (const role of [undefined, null, "viewer", ""]) expect(canConferir({ role })).toBe(false);
  });
});

describe("N66 aviso 'A fatura fechou'", () => {
  const nunca = { kind: "nunca" };
  const base = { invoice: lojaNov, rec: nunca, role: "owner", hasBulkImport: true, archived: false };
  it("shows for closed/overdue, unpaid, not reconciled, who may reconcile, with the plan feature", () => {
    expect(showCloseNotice(base)).toBe(true);
    expect(showCloseNotice({ ...base, invoice: travelNov })).toBe(true);
    expect(showCloseNotice({ ...base, role: "consultant" })).toBe(true);
  });
  it("each condition alone turns it off", () => {
    expect(showCloseNotice({ ...base, invoice: principalNov })).toBe(false);
    expect(showCloseNotice({ ...base, invoice: principalOut })).toBe(false);
    expect(showCloseNotice({ ...base, rec: { kind: "ok" } })).toBe(false);
    expect(showCloseNotice({ ...base, role: "member" })).toBe(false);
    expect(showCloseNotice({ ...base, hasBulkImport: false })).toBe(false);
    expect(showCloseNotice({ ...base, archived: true })).toBe(false);
    expect(showCloseNotice({ ...base, invoice: toInvoice(raw({ status: "open", closing_date: "2026-11-10", total_amount: "0.00" }), "BRL") })).toBe(false);
  });
  it("canConferir = role + plan feature", () => {
    expect(canConferir({ role: "owner", hasBulkImport: true })).toBe(true);
    expect(canConferir({ role: "consultant" })).toBe(true);
    expect(canConferir({ role: "member" })).toBe(false);
    expect(canConferir({ role: "owner", hasBulkImport: false })).toBe(false);
  });
});

// ---- N20/N21: 4 situações x 3 estados da conferência x papel ---------------------------------------------------------
const REC = {
  nunca: null,
  ok: { import_id: 1, concluded_at: "2026-11-26T15:00:00Z", final_difference: { amount: "0.00", currency: "BRL" } },
  diferenca: { import_id: 2, concluded_at: "2026-11-26T15:00:00Z", final_difference: { amount: "12.30", currency: "BRL" } },
};
const SEAL = {
  ok: "✓ Conciliada com a fatura do banco em 26/11",
  diferenca: "⚠ Diferença de R$ 12,30 com a fatura do banco · conciliada em 26/11",
};
const INV = { aberta: principalNov, fechada: travelNov, vencida: lojaNov, paga: principalOut };
const run = (sit, rec, role, extra = {}) => invoiceActions({ invoice: INV[sit], today: TODAY, role, lastReconciliation: REC[rec], ...extra });
const view = (a) => ({
  notice: a.notice, conferir: a.conferir, seal: a.seal && [a.seal.text, a.seal.clickable, a.seal.actionLabel],
  markPaid: a.markPaid, hint: a.hint, paid: a.paidLine, badge: a.paidBadge,
});

describe("N20 ações da fatura (dentro, computador)", () => {
  const link = { kind: "link", label: "Conciliar com a fatura do banco ›" };
  const btn = { kind: "button", label: "Conciliar com a fatura do banco" };
  const sealOk = [SEAL.ok, true, null];
  const sealDif = [SEAL.diferenca, true, "Ver diferença"];
  const expected = {
    "aberta/nunca": { notice: false, conferir: link, seal: null, markPaid: false, hint: null, paid: null, badge: false },
    "aberta/ok": { notice: false, conferir: null, seal: sealOk, markPaid: false, hint: "fecha em 3 dias", paid: null, badge: false },
    "aberta/diferenca": { notice: false, conferir: null, seal: sealDif, markPaid: false, hint: "fecha em 3 dias", paid: null, badge: false },
    "fechada/nunca": { notice: true, conferir: btn, seal: null, markPaid: true, hint: null, paid: null, badge: false },
    "fechada/ok": { notice: false, conferir: null, seal: sealOk, markPaid: true, hint: null, paid: null, badge: false },
    "fechada/diferenca": { notice: false, conferir: null, seal: sealDif, markPaid: true, hint: null, paid: null, badge: false },
    "vencida/nunca": { notice: true, conferir: btn, seal: null, markPaid: true, hint: null, paid: null, badge: false },
    "vencida/ok": { notice: false, conferir: null, seal: sealOk, markPaid: true, hint: null, paid: null, badge: false },
    "vencida/diferenca": { notice: false, conferir: null, seal: sealDif, markPaid: true, hint: null, paid: null, badge: false },
    "paga/nunca": { notice: false, conferir: null, seal: null, markPaid: false, hint: null, paid: "Paga em 07/11 · R$ 1.164,30", badge: true },
    "paga/ok": { notice: false, conferir: null, seal: sealOk, markPaid: false, hint: null, paid: "Paga em 07/11 · R$ 1.164,30", badge: true },
    "paga/diferenca": { notice: false, conferir: null, seal: sealDif, markPaid: false, hint: null, paid: "Paga em 07/11 · R$ 1.164,30", badge: true },
  };
  for (const [key, want] of Object.entries(expected)) {
    const [sit, rec] = key.split("/");
    it(`dono · ${key}`, () => expect(view(run(sit, rec, "owner"))).toEqual(want));
    it(`consultor · ${key} = dono`, () => expect(view(run(sit, rec, "consultant"))).toEqual(want));
  }

  // Membro: sem aviso, sem Conciliar; o selo aparece como texto (sem ação, sem "Ver diferença"); só "Marcar como paga" nas fechadas.
  const memberExpected = {
    "aberta/nunca": { notice: false, conferir: null, seal: null, markPaid: false, hint: "fecha em 3 dias" },
    "aberta/ok": { notice: false, conferir: null, seal: [SEAL.ok, false, null], markPaid: false, hint: "fecha em 3 dias" },
    "aberta/diferenca": { notice: false, conferir: null, seal: [SEAL.diferenca, false, null], markPaid: false, hint: "fecha em 3 dias" },
    "fechada/nunca": { notice: false, conferir: null, seal: null, markPaid: true, hint: null },
    "fechada/ok": { notice: false, conferir: null, seal: [SEAL.ok, false, null], markPaid: true, hint: null },
    "fechada/diferenca": { notice: false, conferir: null, seal: [SEAL.diferenca, false, null], markPaid: true, hint: null },
    "vencida/nunca": { notice: false, conferir: null, seal: null, markPaid: true, hint: null },
    "vencida/ok": { notice: false, conferir: null, seal: [SEAL.ok, false, null], markPaid: true, hint: null },
    "vencida/diferenca": { notice: false, conferir: null, seal: [SEAL.diferenca, false, null], markPaid: true, hint: null },
    "paga/nunca": { notice: false, conferir: null, seal: null, markPaid: false, hint: null },
    "paga/ok": { notice: false, conferir: null, seal: [SEAL.ok, false, null], markPaid: false, hint: null },
    "paga/diferenca": { notice: false, conferir: null, seal: [SEAL.diferenca, false, null], markPaid: false, hint: null },
  };
  for (const [key, want] of Object.entries(memberExpected)) {
    const [sit, rec] = key.split("/");
    it(`membro · ${key}`, () => {
      const v = view(run(sit, rec, "member"));
      expect({ notice: v.notice, conferir: v.conferir, seal: v.seal, markPaid: v.markPaid, hint: v.hint }).toEqual(want);
    });
  }

  it("celular: the notice button is just 'Conciliar fatura'; the open link keeps its text", () => {
    expect(run("vencida", "nunca", "owner", { isMobile: true }).conferir).toEqual({ kind: "button", label: "Conciliar fatura" });
    expect(run("aberta", "nunca", "owner", { isMobile: true }).conferir).toEqual(link);
  });
  it("without the plan feature nothing offers Conferir (and 'Ver diferença' goes away)", () => {
    const a = run("vencida", "nunca", "owner", { hasBulkImport: false });
    expect(a.notice).toBe(false);
    expect(a.conferir).toBeNull();
    expect(a.menu.conferirLabel).toBeNull();
    const d = run("fechada", "diferenca", "owner", { hasBulkImport: false });
    expect(d.seal).toMatchObject({ clickable: false, actionLabel: null });
  });
  it("the most recent wins: the function maps exactly what the BE sent (no older state leaks)", () => {
    expect(run("fechada", "diferenca", "owner").seal.kind).toBe("diferenca");
    expect(run("fechada", "ok", "owner").seal.kind).toBe("ok");
  });
  it("⋯: 'Conciliar…' in any situation (who may), 'Conciliar novamente' after the first; undo payment only when paid", () => {
    for (const sit of ["aberta", "fechada", "vencida", "paga"]) {
      expect(run(sit, "nunca", "owner").menu.conferirLabel).toBe("Conciliar com a fatura do banco");
      expect(run(sit, "ok", "consultant").menu.conferirLabel).toBe("Conciliar novamente");
      expect(run(sit, "diferenca", "owner").menu.conferirLabel).toBe("Conciliar novamente");
      expect(run(sit, "nunca", "member").menu.conferirLabel).toBeNull();
      expect(run(sit, "nunca", "owner").menu.undoPayment).toBe(sit === "paga");
    }
  });
  it("archived: nothing but 'Desarquivar'", () => {
    const a = run("vencida", "nunca", "owner", { archived: true });
    expect(view(a)).toEqual({ notice: false, conferir: null, seal: null, markPaid: false, hint: null, paid: null, badge: false });
    expect(a.unarchive).toBe(true);
    expect(a.menu).toEqual({ conferirLabel: null, undoPayment: false });
    expect(run("vencida", "nunca", "owner").unarchive).toBe(false);
  });
  it("closed with total <= 0: no notice and no 'Marcar como paga'", () => {
    const a = invoiceActions({ invoice: toInvoice(raw({ status: "open", closing_date: "2026-11-10", total_amount: "0.00" }), "BRL"), today: TODAY, role: "owner" });
    expect(a).toMatchObject({ notice: false, conferir: null, markPaid: false });
  });
});

describe("N21 ações do card da fatura (tela inicial)", () => {
  const home = (sit, rec, role, isMobile = false) => invoiceActions({ invoice: INV[sit], today: TODAY, role, lastReconciliation: REC[rec], surface: "home", isMobile });
  it("computador: Ver extrato e + Lançar compra sempre, nessa ordem", () => {
    for (const sit of ["aberta", "fechada", "vencida", "paga"]) expect(home(sit, "nunca", "owner").links).toEqual(["Ver extrato", "+ Lançar compra"]);
  });
  it("Principal: link Conciliar; Loja: aviso, Conciliar, Marcar como paga", () => {
    expect(home("aberta", "nunca", "owner").conferir).toEqual({ kind: "link", label: "Conciliar com a fatura do banco ›" });
    const loja = home("vencida", "nunca", "owner");
    expect(loja).toMatchObject({ notice: true, markPaid: true, conferir: { kind: "button", label: "Conciliar com a fatura do banco" } });
    expect(home("aberta", "nunca", "member").conferir).toBeNull();
  });
  it("conferida: selo + Marcar como paga, sem aviso", () => {
    expect(home("fechada", "ok", "owner")).toMatchObject({ notice: false, conferir: null, markPaid: true, seal: { kind: "ok" } });
    expect(home("fechada", "diferenca", "owner")).toMatchObject({ notice: false, markPaid: true, seal: { kind: "diferenca", actionLabel: "Ver diferença" } });
  });
  it("celular: aberta/paga = 'Ver fatura'; fechada/vencida = aviso + Conferir · Marcar como paga", () => {
    expect(home("aberta", "nunca", "owner", true)).toMatchObject({ links: ["Ver fatura"], conferir: null });
    expect(home("paga", "nunca", "owner", true).links).toEqual(["Ver fatura"]);
    const v = home("vencida", "nunca", "owner", true);
    expect(v).toMatchObject({ notice: true, conferir: { kind: "button", label: "Conciliar fatura" }, markPaid: true, links: [] });
    expect(home("fechada", "ok", "owner", true)).toMatchObject({ notice: false, conferir: null, markPaid: true, links: [], seal: { kind: "ok" } });
  });
  it("celular, outro papel: só Marcar como paga", () => {
    expect(home("vencida", "nunca", "member", true)).toMatchObject({ notice: false, conferir: null, markPaid: true, links: [] });
  });
});

describe("invoiceActions: last_reconciliation ausente (undefined) = desconhecido (§5), diferente de null = nunca", () => {
  const absent = (sit, role = "owner", extra = {}) => invoiceActions({ invoice: INV[sit], today: TODAY, role, ...extra });
  it.each(["fechada", "vencida"])("%s: sem aviso e sem selo, só o link 'Conciliar…' (nunca afirma 'não conciliada')", (sit) => {
    const a = absent(sit);
    expect(a.notice).toBe(false);
    expect(a.seal).toBeNull();
    expect(a.conferir).toEqual({ kind: "link", label: "Conciliar com a fatura do banco ›" });
    expect(a.markPaid).toBe(true);
  });
  it("aberta: o link continua", () => {
    expect(absent("aberta").conferir).toEqual({ kind: "link", label: "Conciliar com a fatura do banco ›" });
  });
  it("o ⋯ mantém 'Conciliar com a fatura do banco' para quem pode e nada para quem não pode", () => {
    expect(absent("fechada").menu.conferirLabel).toBe("Conciliar com a fatura do banco");
    expect(absent("fechada", "member").menu.conferirLabel).toBeNull();
    expect(absent("fechada", "member").conferir).toBeNull();
  });
  it("null explícito continua sendo 'nunca conferida' (aviso + botão)", () => {
    const a = absent("fechada", "owner", { lastReconciliation: null });
    expect(a.notice).toBe(true);
    expect(a.conferir.kind).toBe("button");
  });
});

describe("vencida sem days_overdue (fatura avulsa e histórico não trazem)", () => {
  const noDays = (o) => { const r = raw({ status: "open", is_overdue: true, closing_date: "2026-11-10", due_date: "2026-11-17" }); delete r.days_overdue; return { ...r, ...o }; };
  it("conta do vencimento até o hoje local; o valor do BE, quando vem, manda", () => {
    expect(toInvoice(noDays({}), "BRL").daysOverdue).toBe(10);
    expect(invoiceSituation(toInvoice(noDays({}), "BRL"), TODAY).label).toBe("Vencida há 10 dias");
    expect(toInvoice(noDays({ days_overdue: 7 }), "BRL").daysOverdue).toBe(7);
  });
  it("sem 'hoje' ou sem vencimento não inventa número; paga nunca fica vencida", () => {
    expect(realToInvoice(noDays({}), "BRL").daysOverdue).toBeNull();
    expect(toInvoice(noDays({ due_date: null }), "BRL").daysOverdue).toBeNull();
    expect(toInvoice(noDays({ status: "paid" }), "BRL").daysOverdue).toBeNull();
  });
});
