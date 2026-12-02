import { describe, it, expect } from "vitest";
import { toInvoice } from "../invoiceStatus.js";
import { markPaidForm } from "../markPaid.js";

const TODAY = "2026-11-27";
const loja = { id: 2, description: "Loja", currency: "BRL", account_id: "acc-1" };
const lojaNov = toInvoice({ year: 2026, month: 11, status: "closed", is_overdue: true, days_overdue: 10, due_date: "2026-11-17", closing_date: "2026-11-10", total_amount: "315.76" }, "BRL");
const accounts = [
  { id: "acc-1", name: "Itaú", currency: "BRL" }, { id: "acc-2", name: "Nubank", currency: "BRL" }, { id: "acc-3", name: "Wise", currency: "USD" },
];
const form = (o = {}) => markPaidForm({ card: loja, invoice: lojaNov, accounts, today: TODAY, form: {}, ...o });

describe("N37 marcar como paga (janela)", () => {
  it("defaults: today's date, the card's account, only accounts in the card currency", () => {
    const f = form();
    expect(f.title).toBe("Marcar fatura de novembro como paga");
    expect(f.context).toBe("Loja · venceu 17/11 · R$ 315,76");
    expect(f.date).toBe("2026-11-27");
    expect(f.accountId).toBe("acc-1");
    expect(f.options.map((o) => o.id)).toEqual(["acc-1", "acc-2"]);
    expect(f.valueText).toBe("R$ 315,76");
    expect(f.canSubmit).toBe(true);
    expect(f.request).toEqual({ paid_date: "2026-11-27", account_id: "acc-1" });
  });
  it("explanation, desktop and mobile", () => {
    expect(form().explanation).toBe("O valor sai do saldo da conta escolhida na data informada. O limite do Loja volta a ter R$ 315,76.");
    expect(form({ isMobile: true }).explanation).toBe("O valor sai do saldo da conta escolhida na data informada. O limite volta a ter R$ 315,76.");
  });
  it("the person can change account and date", () => {
    const f = form({ form: { paidDate: "2026-11-20", accountId: "acc-2" } });
    expect(f.request).toEqual({ paid_date: "2026-11-20", account_id: "acc-2" });
  });
  it("future date: error and blocked; today is fine", () => {
    const f = form({ form: { paidDate: "2026-11-28" } });
    expect(f.dateError).toBe("A data do pagamento não pode ser depois de hoje.");
    expect(f.canSubmit).toBe(false);
    expect(form({ form: { paidDate: "2026-11-27" } }).dateError).toBeNull();
  });
  it("card without account: none chosen and blocked until choosing", () => {
    const f = form({ card: { ...loja, account_id: null } });
    expect(f.accountId).toBeNull();
    expect(f.canSubmit).toBe(false);
    expect(form({ card: { ...loja, account_id: null }, form: { accountId: "acc-2" } }).canSubmit).toBe(true);
  });
  it("an account of another currency is never accepted", () => {
    expect(form({ form: { accountId: "acc-3" } })).toMatchObject({ accountId: null, canSubmit: false });
  });
  it("card account in another currency than listed: the list is just the card's account", () => {
    const f = form({ accounts: [accounts[2]], card: { ...loja, account_id: "acc-3", currency: "USD" }, invoice: toInvoice({ year: 2026, month: 11, status: "closed", due_date: "2026-12-02", total_amount: "10.00" }, "USD") });
    expect(f.options.map((o) => o.id)).toEqual(["acc-3"]);
    expect(f.valueText).toBe("US$ 10,00");
  });
  it("no account in the card currency: empty list, nothing chosen, blocked (never another currency)", () => {
    const f = form({ accounts: [accounts[2]], card: { ...loja, account_id: "acc-3" } });
    expect(f.options).toEqual([]);
    expect(f).toMatchObject({ accountId: null, canSubmit: false });
  });
  it("the list never mixes currencies", () => {
    expect(form().options.every((o) => o.currency === "BRL")).toBe(true);
  });
  it("already paid and open invoices cannot be paid", () => {
    const paid = toInvoice({ year: 2026, month: 10, status: "paid", due_date: "2026-11-07", paid_date: "2026-11-07", total_amount: "100.00" }, "BRL");
    expect(form({ invoice: paid })).toMatchObject({ canSubmit: false, error: "Esta fatura já está marcada como paga." });
    const open = toInvoice({ year: 2026, month: 11, status: "open", due_date: "2026-12-07", total_amount: "100.00" }, "BRL");
    expect(form({ invoice: open }).canSubmit).toBe(false);
  });
  it("unknown total: the T162 phrase and blocked, never R$ 0,00", () => {
    const f = form({ invoice: toInvoice({ year: 2026, month: 11, status: "closed", due_date: "2026-12-02", total_amount: null }, "BRL") });
    expect(f.valueText).toBe("—");
    expect(f.explanation).toBe("O valor sai do saldo da conta escolhida na data informada. O limite do Loja volta a ter o valor desta fatura.");
    expect(f.canSubmit).toBe(false);
  });
  it("a closed invoice not yet due says 'vence'", () => {
    const f = form({ invoice: toInvoice({ year: 2026, month: 11, status: "closed", due_date: "2026-12-02", total_amount: "10.00" }, "BRL") });
    expect(f.context).toBe("Loja · vence 02/12 · R$ 10,00");
  });
});
