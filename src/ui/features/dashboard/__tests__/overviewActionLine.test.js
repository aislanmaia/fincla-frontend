import { describe, expect, it } from "vitest";
import { actionLineId, cardLineEntries } from "../overviewAlertsView.js";

const A = (id, level, extra = {}) => ({ id, level, type: "budget_exceeded", category: { tag_id: `tag-${id}`, name: id }, ...extra });
const U1 = A("u1", "urgent");
const U2 = A("u2", "urgent");
const T1 = A("t1", "attention");
const T2 = A("t2", "attention");
const T3 = A("t3", "attention");
const NO_INCOME = A("no-income", "urgent", { type: "no_income", category: undefined });
const INVOICE = A("invoice-due-7", "urgent", { type: "invoice_due", category: undefined });
const ids = (list) => list.map((e) => e.alertId);
const response = (alerts) => ({ alerts });

describe("a linha que a ação do estado resolve (BUG-02)", () => {
  it("sem prioridade a regra é a de sempre: 3 linhas na ordem e o resto no +N", () => {
    const { entries, hidden } = cardLineEntries(response([U1, U2, T1, T2, T3]));
    expect(ids(entries)).toEqual(["u1", "u2", "t1"]);
    expect(ids(hidden)).toEqual(["t2", "t3"]);
  });

  it("a linha prioritária que cairia no +N sobe para as 3 visíveis; o +N absorve a última outra, e a ordem por nível continua", () => {
    const { entries, hidden } = cardLineEntries(response([U1, U2, T1, T2, T3]), { priorityId: "t3" });
    expect(ids(entries)).toEqual(["u1", "u2", "t3"]);
    expect(ids(hidden)).toEqual(["t1", "t2"]);
  });

  it("a prioritária que já está à vista não muda nada", () => {
    const { entries, hidden } = cardLineEntries(response([U1, U2, T1, T2]), { priorityId: "u2" });
    expect(ids(entries)).toEqual(["u1", "u2", "t1"]);
    expect(ids(hidden)).toEqual(["t2"]);
  });

  it("a prioritária entra na posição dela pela ordem, não no começo nem no fim por acaso", () => {
    const { entries, hidden } = cardLineEntries(response([U1, T1, T2, { ...NO_INCOME, level: "attention" }]), { priorityId: "no-income" });
    expect(ids(entries)).toEqual(["u1", "t1", "no-income"]);
    expect(ids(hidden)).toEqual(["t2"]);
  });

  it("id que não existe nas linhas não mexe em nada", () => {
    const { entries } = cardLineEntries(response([U1, U2, T1, T2]), { priorityId: "nao-existe" });
    expect(ids(entries)).toEqual(["u1", "u2", "t1"]);
  });
});

describe("actionLineId: qual aviso cada ação resolve", () => {
  const alerts = [U1, T1, NO_INCOME, INVOICE];
  it.each([
    [{ kind: "register-income" }, {}, "no-income"],
    [{ kind: "mark-invoice-paid" }, { dueInvoice: { entry: { cardId: 7 } } }, "invoice-due-7"],
    [{ kind: "view-invoice" }, { dueInvoice: { entry: { cardId: 7 } } }, "invoice-due-7"],
    [{ kind: "see-where-it-went" }, {}, "rhythm"],
    [{ kind: "view-category", categoryTagId: "tag-t1", categoryName: "t1" }, {}, "t1"],
    [{ kind: "view-category", categoryTagId: "tag-u1", categoryName: "u1" }, {}, "u1"],
  ])("%j → %s", (action, ctx, expected) => {
    expect(actionLineId(action, { alerts, ...ctx })).toBe(expected);
  });

  it("sem aviso correspondente (ou sem ação), devolve null: a ação fica no fim da coluna", () => {
    expect(actionLineId({ kind: "register-income" }, { alerts: [U1] })).toBeNull();
    expect(actionLineId({ kind: "mark-invoice-paid" }, { alerts, dueInvoice: { entry: { cardId: 9 } } })).toBeNull();
    expect(actionLineId({ kind: "view-category", categoryTagId: "x", categoryName: "x" }, { alerts })).toBeNull();
    expect(actionLineId({ kind: "see-income" }, { alerts })).toBeNull();
    expect(actionLineId(null, { alerts })).toBeNull();
    expect(actionLineId({ kind: "register-income" }, { alerts: null })).toBeNull();
  });
});
