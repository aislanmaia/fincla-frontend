import { describe, expect, it } from "vitest";
import {
  ACCOUNT_TYPES, ACTIONS, CARD_BRANDS, CATEGORY_OPTIONS, DEFAULT_CATEGORIES, MOTIVES, OPEN_FINANCE_ENABLED, STEPS,
  accountErrors, canAdvance, cardErrors, initialState, reducer, stepCounterLabel, summaryRows, toSubmitData,
} from "../flowModel.js";

const run = (state, ...actions) => actions.reduce(reducer, state);
const A = ACTIONS;

const filledAccount = (s) => run(s, { type: A.PATCH_ACCOUNT, patch: { name: "Conta principal", type: "checking", balance: "2.450,00" } });
const filledCard = (s) =>
  run(s, { type: A.PATCH_CARD, patch: { hasCard: true, nickname: "Nubank", brand: "mastercard", last4: "7728", closingDay: "3", dueDay: "10", limit: "5.000" } });

/** Estado completo, caminho feliz. */
function happy() {
  let s = initialState("Marina");
  s = run(s, { type: A.TOGGLE_MOTIVE, key: "control_card" }, { type: A.TOGGLE_MOTIVE, key: "save_for_goal" });
  s = filledCard(filledAccount(s));
  s = run(
    s,
    { type: A.PATCH_INCOME, patch: { kind: "fixed", amount: "4.800,00", day: "5" } },
    { type: A.PATCH_GOAL, patch: { name: "Reserva de emergência", amount: "18.000" } },
    { type: A.SET_WHATSAPP_ACTIVE, active: true },
  );
  return s;
}

describe("constants", () => {
  it("has the 7 steps in order and Open Finance off", () => {
    expect(STEPS).toEqual(["motive", "account", "card", "income", "categories", "whatsapp", "done"]);
    expect(OPEN_FINANCE_ENABLED).toBe(false);
  });
  it("maps motives to API keys (spec 9.5)", () => {
    expect(Object.fromEntries(MOTIVES.map((m) => [m.label, m.key]))).toEqual({
      "Entender pra onde vai meu dinheiro": "understand_spending",
      "Controlar o cartão de crédito": "control_card",
      "Juntar dinheiro para uma meta": "save_for_goal",
      "Sair do vermelho": "get_out_of_debt",
      "Organizar com a família": "organize_with_family",
    });
  });
  it("maps account types, brands and categories", () => {
    expect(Object.fromEntries(ACCOUNT_TYPES.map((t) => [t.label, t.value]))).toEqual({
      Corrente: "checking", Poupança: "savings", Investimento: "investment", Carteira: "wallet",
    });
    expect(Object.fromEntries(CARD_BRANDS.map((b) => [b.label, b.value]))).toEqual({
      Mastercard: "mastercard", Visa: "visa", Elo: "elo", Outro: "other",
    });
    expect(Object.fromEntries(CATEGORY_OPTIONS.map((c) => [c.label, c.id]))).toEqual({
      Moradia: "moradia", Alimentação: "alimentacao", Transporte: "transporte", Lazer: "lazer",
      Saúde: "saude", Assinaturas: "assinaturas", Educação: "educacao",
    });
    expect(initialState().categories).toEqual(["moradia", "alimentacao", "transporte"]);
    expect(DEFAULT_CATEGORIES).toEqual(["moradia", "alimentacao", "transporte"]);
  });
});

describe("R1 motives", () => {
  it("requires at least one and ignores unchecking the last", () => {
    let s = initialState();
    expect(canAdvance(s)).toBe(false);
    s = run(s, { type: A.TOGGLE_MOTIVE, key: "control_card" });
    expect(canAdvance(s)).toBe(true);
    s = run(s, { type: A.TOGGLE_MOTIVE, key: "control_card" });
    expect(s.motives).toEqual(["control_card"]);
  });
  it("unchecks when there is more than one and rejects unknown keys", () => {
    let s = run(initialState(), { type: A.TOGGLE_MOTIVE, key: "control_card" }, { type: A.TOGGLE_MOTIVE, key: "get_out_of_debt" });
    s = run(s, { type: A.TOGGLE_MOTIVE, key: "control_card" }, { type: A.TOGGLE_MOTIVE, key: "bogus" });
    expect(s.motives).toEqual(["get_out_of_debt"]);
  });
});

describe("R2 account", () => {
  const at = (patch) => run(initialState(), { type: A.PATCH_ACCOUNT, patch });
  it("reads BRL balance and blocks empty / invalid (never becomes 0)", () => {
    expect(accountErrors(at({ name: "Itaú", balance: "1.234,56" }))).toEqual({});
    expect(accountErrors(at({ name: "Itaú", balance: "abc" })).balance).toBeTruthy();
    expect(accountErrors(at({ name: "Itaú", balance: "" })).balance).toBeTruthy();
    expect(accountErrors(at({ name: "  ", balance: "10" })).name).toBeTruthy();
    expect(accountErrors(at({ name: "x", type: "crypto", balance: "10" })).type).toBeTruthy();
  });
  it("gates the account step in canAdvance", () => {
    const s = { ...at({ name: "Itaú", balance: "abc" }), step: 1 };
    expect(canAdvance(s)).toBe(false);
    expect(canAdvance({ ...at({ name: "Itaú", balance: "0,00" }), step: 1 })).toBe(true);
  });
});

describe("R3 / R3b card", () => {
  const card = (patch) => run(initialState(), { type: A.PATCH_CARD, patch: { hasCard: true, nickname: "N", brand: "visa", last4: "1234", closingDay: "3", dueDay: "10", ...patch } });
  it("accepts a complete card with optional limit", () => {
    expect(cardErrors(card({}))).toEqual({});
    expect(cardErrors(card({ limit: "5.000" }))).toEqual({});
  });
  it("requires exactly 4 digits", () => {
    for (const bad of ["", "123", "12345", "12a4", " 123"]) expect(cardErrors(card({ last4: bad })).last4).toBeTruthy();
    expect(cardErrors(card({ last4: "0000" })).last4).toBeUndefined();
  });
  it("validates days 1-31", () => {
    for (const bad of ["", "0", "32", "x", "1.5"]) {
      expect(cardErrors(card({ closingDay: bad })).closingDay).toBeTruthy();
      expect(cardErrors(card({ dueDay: bad })).dueDay).toBeTruthy();
    }
    expect(cardErrors(card({ closingDay: "31", dueDay: "1" }))).toEqual({});
  });
  it("requires nickname and brand; invalid limit blocks", () => {
    expect(cardErrors(card({ nickname: " " })).nickname).toBeTruthy();
    expect(cardErrors(card({ brand: "" })).brand).toBeTruthy();
    expect(cardErrors(card({ limit: "abc" })).limit).toBeTruthy();
  });
  it("canAdvance: 'Não uso cartão' passes; unanswered or incomplete does not", () => {
    const at = (c) => ({ ...c, step: 2 });
    expect(canAdvance(at(initialState()))).toBe(false);
    expect(canAdvance(at(run(initialState(), { type: A.PATCH_CARD, patch: { hasCard: false } })))).toBe(true);
    expect(canAdvance(at(run(initialState(), { type: A.PATCH_CARD, patch: { hasCard: true } })))).toBe(false);
    expect(canAdvance(at(card({})))).toBe(true);
  });
});

describe("income and goal (R6, R7)", () => {
  const at = (income, goal = {}) => ({ ...run(initialState(), { type: A.PATCH_INCOME, patch: income }, { type: A.PATCH_GOAL, patch: goal }), step: 3 });
  it("needs an answer; fixed needs amount and day", () => {
    expect(canAdvance(at({}))).toBe(false);
    expect(canAdvance(at({ kind: "varies" }))).toBe(true);
    expect(canAdvance(at({ kind: "skip" }))).toBe(true);
    expect(canAdvance(at({ kind: "fixed", amount: "", day: "5" }))).toBe(false);
    expect(canAdvance(at({ kind: "fixed", amount: "abc", day: "5" }))).toBe(false);
    expect(canAdvance(at({ kind: "fixed", amount: "4.800,00", day: "" }))).toBe(false);
    expect(canAdvance(at({ kind: "fixed", amount: "4.800,00", day: "32" }))).toBe(false);
    expect(canAdvance(at({ kind: "fixed", amount: "4.800,00", day: "5" }))).toBe(true);
  });
  it("goal amount may be empty (no goal) but not invalid", () => {
    expect(canAdvance(at({ kind: "varies" }, { name: "Viagem", amount: "" }))).toBe(true);
    expect(canAdvance(at({ kind: "varies" }, { name: "Viagem", amount: "xx" }))).toBe(false);
  });
});

describe("R8 categories", () => {
  it("requires at least one and toggles by id", () => {
    let s = { ...initialState(), step: 4 };
    expect(canAdvance(s)).toBe(true);
    s = run(s, ...DEFAULT_CATEGORIES.map((id) => ({ type: A.TOGGLE_CATEGORY, id })));
    expect(s.categories).toEqual([]);
    expect(canAdvance(s)).toBe(false);
    s = run(s, { type: A.TOGGLE_CATEGORY, id: "lazer" }, { type: A.TOGGLE_CATEGORY, id: "negocios" });
    expect(s.categories).toEqual(["lazer"]);
    expect(canAdvance(s)).toBe(true);
  });
});

describe("navigation", () => {
  it("next/back clamp and keep the filled data (back only undoes the screen)", () => {
    let s = filledAccount(initialState());
    s = run(s, { type: A.NEXT }, { type: A.NEXT }, { type: A.BACK });
    expect(s.step).toBe(1);
    expect(s.account.name).toBe("Conta principal");
    expect(run(initialState(), { type: A.BACK }).step).toBe(0);
    expect(run({ ...initialState(), step: 6 }, { type: A.NEXT }).step).toBe(6);
  });
  it("skip marks the step and advances; motive and done are not skippable", () => {
    const s = run({ ...initialState(), step: 1 }, { type: A.SKIP_STEP });
    expect(s.skipped.account).toBe(true);
    expect(s.step).toBe(2);
    expect(run(initialState(), { type: A.SKIP_STEP }).step).toBe(0);
    expect(run({ ...initialState(), step: 6 }, { type: A.SKIP_STEP }).step).toBe(6);
  });
  it("editing a skipped step un-skips it", () => {
    let s = run({ ...initialState(), step: 1 }, { type: A.SKIP_STEP });
    s = run(s, { type: A.PATCH_ACCOUNT, patch: { name: "x" } });
    expect(s.skipped.account).toBe(false);
  });
  it("R5: skip-all jumps to step 7 and marks everything for later", () => {
    const s = run(initialState("Ana"), { type: A.SKIP_ALL });
    expect(s.step).toBe(6);
    expect(s.skipAll).toBe(true);
    expect(summaryRows(s).every((r) => !r.done)).toBe(true);
  });
  it("goTo accepts ids and indexes, rejects bad ones", () => {
    expect(run(initialState(), { type: A.GO_TO, step: "card" }).step).toBe(2);
    expect(run(initialState(), { type: A.GO_TO, step: 99 }).step).toBe(0);
  });
  it("counter label", () => {
    expect(stepCounterLabel(1)).toBe("1/7");
    expect(stepCounterLabel(6)).toBe("6/7");
    expect(stepCounterLabel(7)).toBe("Pronto");
  });
});

describe("summaryRows (R9)", () => {
  const byKey = (s) => Object.fromEntries(summaryRows(s).map((r) => [r.key, r]));
  it("shows everything configured", () => {
    const rows = byKey(happy());
    expect(summaryRows(happy()).map((r) => r.label)).toEqual(["Conta", "Cartão", "Renda e Meta", "Categorias", "WhatsApp"]);
    expect(rows.account.value).toBe("Conta principal · Corrente");
    expect(rows.card.value).toBe("Nubank · final 7728");
    expect(rows.incomeGoal.value).toBe("R$ 4.800,00 por mês, dia 5 · Reserva de emergência: R$ 18.000,00");
    expect(rows.categories.value).toBe("Moradia, Alimentação, Transporte");
    expect(rows.whatsapp.value).toBe("Conectado");
    expect(Object.values(rows).every((r) => r.done)).toBe(true);
  });
  it("skipped items read 'Configurar depois' (categories: Padrão) and never 'done'", () => {
    let s = initialState();
    s = run({ ...s, step: 1 }, { type: A.SKIP_STEP }, { type: A.SKIP_STEP }, { type: A.SKIP_STEP }, { type: A.SKIP_STEP }, { type: A.SKIP_STEP });
    const rows = byKey(s);
    expect(rows.account).toMatchObject({ value: "Configurar depois", done: false });
    expect(rows.card).toMatchObject({ value: "Configurar depois", done: false });
    expect(rows.incomeGoal).toMatchObject({ value: "Configurar depois", done: false });
    expect(rows.categories).toMatchObject({ value: "Padrão (ajustar depois)", done: false });
    expect(rows.whatsapp).toMatchObject({ value: "Configurar depois", done: false });
  });
  it("a card without an account is never shown as created", () => {
    const s = filledCard(initialState());
    expect(byKey(s).card.done).toBe(false);
  });
  it("varying income reads 'Renda variável'; 'Não uso cartão' is later", () => {
    const s = run(filledAccount(initialState()), { type: A.PATCH_CARD, patch: { hasCard: false } }, { type: A.PATCH_INCOME, patch: { kind: "varies" } });
    expect(byKey(s).incomeGoal.value).toBe("Renda variável");
    expect(byKey(s).card.value).toBe("Configurar depois");
  });
  it("goal without a valid amount is not listed", () => {
    const s = run(initialState(), { type: A.PATCH_INCOME, patch: { kind: "skip" } }, { type: A.PATCH_GOAL, patch: { name: "Viagem", amount: "" } });
    expect(byKey(s).incomeGoal).toMatchObject({ value: "Configurar depois", done: false });
  });
});

describe("toSubmitData (contract 00-contract.md)", () => {
  it("full journey", () => {
    expect(toSubmitData(happy())).toEqual({
      firstName: "Marina",
      skipAll: false,
      motives: ["control_card", "save_for_goal"],
      account: { name: "Conta principal", type: "checking", balance: "2.450,00" },
      card: { nickname: "Nubank", brand: "mastercard", last4: "7728", closingDay: 3, dueDay: 10, limit: "5.000" },
      income: { kind: "fixed", amount: "4.800,00", day: 5 },
      goal: { name: "Reserva de emergência", amount: "18.000" },
      categories: ["moradia", "alimentacao", "transporte"],
    });
  });
  it("card limit may be empty and numbers are numbers", () => {
    const s = run(happy(), { type: A.PATCH_CARD, patch: { limit: "" } });
    expect(toSubmitData(s).card).toMatchObject({ limit: "", closingDay: 3, dueDay: 10 });
  });
  it("skipped steps become null / skip / [] (categories: default)", () => {
    const s = run({ ...happy(), step: 1 }, { type: A.SKIP_STEP }, { type: A.SKIP_STEP }, { type: A.SKIP_STEP }, { type: A.SKIP_STEP });
    expect(toSubmitData(s)).toMatchObject({ account: null, card: null, income: { kind: "skip" }, goal: null, categories: [], motives: ["control_card", "save_for_goal"] });
  });
  it("card only exists with an account", () => {
    expect(toSubmitData(filledCard(initialState())).card).toBeNull();
    const noAccount = run(happy(), { type: A.PATCH_ACCOUNT, patch: { balance: "abc" } });
    expect(toSubmitData(noAccount).card).toBeNull();
  });
  it("'Não uso cartão' and varying income", () => {
    const s = run(happy(), { type: A.PATCH_CARD, patch: { hasCard: false } }, { type: A.PATCH_INCOME, patch: { kind: "varies" } });
    expect(toSubmitData(s)).toMatchObject({ card: null, income: { kind: "varies" } });
  });
  it("skip-all sends only org-level data", () => {
    const s = run(happy(), { type: A.SKIP_ALL });
    expect(toSubmitData(s)).toEqual({
      firstName: "Marina", skipAll: true, motives: ["control_card", "save_for_goal"],
      account: null, card: null, income: { kind: "skip" }, goal: null, categories: [],
    });
  });
  it("empty first name and unanswered income", () => {
    const d = toSubmitData(initialState());
    expect(d.firstName).toBe("");
    expect(d.income).toEqual({ kind: "skip" });
    expect(d.motives).toEqual([]);
  });
  it("never leaks an invalid goal amount as a goal", () => {
    const s = run(initialState(), { type: A.PATCH_GOAL, patch: { name: "Viagem", amount: "xx" } });
    expect(toSubmitData(s).goal).toBeNull();
  });
});
