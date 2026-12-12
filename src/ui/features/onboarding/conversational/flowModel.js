/**
 * Modelo puro do onboarding conversacional (sem React). Spec: qa/onboarding-SPEC.md §2, §3, §9.
 * Contrato de saída: qa/onboarding-briefings/00-contract.md (`toSubmitData`).
 */
import { moneyInputStatus, parseMoneyInputFor } from "../../../money/moneyInput.js";
import { formatMoneyPlainSpace } from "../../../money/formatMoney.js";

/** Open Finance existe como tela, mas o Fincla não tem a integração: nunca aparece. */
export const OPEN_FINANCE_ENABLED = false;

const BASE_CURRENCY = "BRL";

export const STEPS = Object.freeze(["motive", "account", "card", "income", "goal", "categories", "whatsapp", "done"]);
export const STEP_COUNT = STEPS.length;
/** Passos que "Pular" pode marcar como "Configurar depois". */
export const SKIPPABLE_STEPS = Object.freeze(["account", "card", "income", "goal", "categories", "whatsapp"]);

export const LATER_TEXT = "Configurar depois";
export const NO_GOAL_TEXT = "Sem meta por enquanto";
export const GOAL_AMOUNT_LATER_TEXT = "valor a definir";
export const DEFAULT_CATEGORIES_TEXT = "Padrão (ajustar depois)";

/* ─── Mapas UI → API (spec §9) ─────────────────────────────── */

export const MOTIVES = Object.freeze([
  { key: "understand_spending", label: "Entender pra onde vai meu dinheiro" },
  { key: "control_card", label: "Controlar o cartão de crédito" },
  { key: "save_for_goal", label: "Juntar dinheiro para uma meta" },
  { key: "get_out_of_debt", label: "Sair do vermelho" },
  { key: "organize_with_family", label: "Organizar com a família" },
]);

export const ACCOUNT_TYPES = Object.freeze([
  { value: "checking", label: "Corrente" },
  { value: "savings", label: "Poupança" },
  { value: "investment", label: "Investimento" },
  { value: "wallet", label: "Carteira" },
]);

export const CARD_BRANDS = Object.freeze([
  { value: "mastercard", label: "Mastercard" },
  { value: "visa", label: "Visa" },
  { value: "elo", label: "Elo" },
  { value: "other", label: "Outro" },
]);

/** 7 chips (Mercado e Restaurante fundidos em Alimentação). Ids de `onboardingFlowCategories.js`. */
export const CATEGORY_OPTIONS = Object.freeze([
  { id: "moradia", label: "Moradia" },
  { id: "alimentacao", label: "Alimentação" },
  { id: "transporte", label: "Transporte" },
  { id: "lazer", label: "Lazer" },
  { id: "saude", label: "Saúde" },
  { id: "assinaturas", label: "Assinaturas" },
  { id: "educacao", label: "Educação" },
]);
export const DEFAULT_CATEGORIES = Object.freeze(["moradia", "alimentacao", "transporte"]);

export const GOAL_OPTIONS = Object.freeze([
  "Reserva de emergência",
  "Viagem",
  "Quitar dívidas",
  "Investir todo mês",
]);

export const INCOME_DAY_CHIPS = Object.freeze([1, 5, 10, 15, 20]);
export const CLOSING_DAY_CHIPS = Object.freeze([1, 2, 3, 4, 5, 6, 7]);
export const DUE_DAY_CHIPS = Object.freeze([7, 8, 9, 10, 11, 12, 13]);

const MOTIVE_KEYS = new Set(MOTIVES.map((m) => m.key));
const ACCOUNT_TYPE_VALUES = new Set(ACCOUNT_TYPES.map((t) => t.value));
const BRAND_VALUES = new Set(CARD_BRANDS.map((b) => b.value));
const CATEGORY_IDS = new Set(CATEGORY_OPTIONS.map((c) => c.id));

/* ─── Estado ───────────────────────────────────────────────── */

export function initialState(firstName = "") {
  return {
    step: 0, // índice em STEPS
    firstName: String(firstName ?? "").trim(),
    skipAll: false,
    skipped: {}, // { account: true, ... } = "Configurar depois"
    motives: [], // chaves da API
    account: { name: "", type: "checking", balance: "" },
    // hasCard: null (não respondeu) | true | false ("Não uso cartão" / "Não tenho agora")
    card: { hasCard: null, nickname: "", brand: "", last4: "", closingDay: "", dueDay: "", limit: "" },
    // kind: null | "fixed" | "varies" | "skip"
    income: { kind: null, amount: "", day: "" },
    // none: "Nenhuma por enquanto" (resposta dada). Sem valor, a meta não é criada: só fica guardada na tela.
    goal: { name: "", amount: "", none: false },
    categories: [...DEFAULT_CATEGORIES],
    whatsappActive: false,
  };
}

export const ACTIONS = Object.freeze({
  TOGGLE_MOTIVE: "toggleMotive",
  PATCH_ACCOUNT: "patchAccount",
  PATCH_CARD: "patchCard",
  PATCH_INCOME: "patchIncome",
  PATCH_GOAL: "patchGoal",
  TOGGLE_CATEGORY: "toggleCategory",
  SET_WHATSAPP_ACTIVE: "setWhatsappActive",
  NEXT: "next",
  BACK: "back",
  SKIP_STEP: "skipStep",
  SKIP_ALL: "skipAll",
  GO_TO: "goTo",
});

const toggle = (list, item) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

export function reducer(state, action) {
  switch (action.type) {
    case ACTIONS.TOGGLE_MOTIVE: {
      if (!MOTIVE_KEYS.has(action.key)) return state;
      // R1: desmarcar o último motivo não faz nada.
      if (state.motives.length === 1 && state.motives[0] === action.key) return state;
      return { ...state, motives: toggle(state.motives, action.key) };
    }
    case ACTIONS.PATCH_ACCOUNT:
      return { ...state, account: { ...state.account, ...action.patch }, skipped: { ...state.skipped, account: false } };
    case ACTIONS.PATCH_CARD:
      return { ...state, card: { ...state.card, ...action.patch }, skipped: { ...state.skipped, card: false } };
    case ACTIONS.PATCH_INCOME:
      return { ...state, income: { ...state.income, ...action.patch }, skipped: { ...state.skipped, income: false } };
    case ACTIONS.PATCH_GOAL:
      return { ...state, goal: { ...state.goal, ...action.patch }, skipped: { ...state.skipped, goal: false } };
    case ACTIONS.TOGGLE_CATEGORY: {
      if (!CATEGORY_IDS.has(action.id)) return state;
      return { ...state, categories: toggle(state.categories, action.id), skipped: { ...state.skipped, categories: false } };
    }
    case ACTIONS.SET_WHATSAPP_ACTIVE:
      return { ...state, whatsappActive: Boolean(action.active), skipped: { ...state.skipped, whatsapp: false } };
    case ACTIONS.NEXT:
      return { ...state, step: Math.min(state.step + 1, STEP_COUNT - 1) };
    case ACTIONS.BACK:
      // Voltar desfaz só a tela; o que já foi preenchido continua no estado.
      return { ...state, step: Math.max(state.step - 1, 0) };
    case ACTIONS.GO_TO: {
      const i = typeof action.step === "string" ? STEPS.indexOf(action.step) : action.step;
      if (!Number.isInteger(i) || i < 0 || i >= STEP_COUNT) return state;
      return { ...state, step: i };
    }
    case ACTIONS.SKIP_STEP: {
      const id = STEPS[state.step];
      if (!SKIPPABLE_STEPS.includes(id)) return state;
      return { ...state, skipped: { ...state.skipped, [id]: true }, step: Math.min(state.step + 1, STEP_COUNT - 1) };
    }
    case ACTIONS.SKIP_ALL:
      // R5: "Prefiro configurar por conta própria" vai direto ao passo 7.
      return {
        ...state,
        skipAll: true,
        skipped: { account: true, card: true, income: true, goal: true, categories: true, whatsapp: true },
        step: STEP_COUNT - 1,
      };
    default:
      return state;
  }
}

/* ─── Validações (R1–R10) ──────────────────────────────────── */

const isDay = (v) => {
  const s = String(v ?? "").trim();
  if (!/^\d{1,2}$/.test(s)) return false;
  const n = Number(s);
  return n >= 1 && n <= 31;
};
const moneyStatus = (v) => moneyInputStatus(v, BASE_CURRENCY);

/** R1 */
export const isMotivesValid = (s) => s.motives.length >= 1;

/** R2: nome, tipo e saldo preenchidos e lidos; saldo vazio ou inválido bloqueia (nunca vira 0). */
export function accountErrors(s) {
  const errors = {};
  if (!s.account.name.trim()) errors.name = "Dê um nome para a conta.";
  if (!ACCOUNT_TYPE_VALUES.has(s.account.type)) errors.type = "Escolha o tipo da conta.";
  if (moneyStatus(s.account.balance) !== "ok") errors.balance = "Informe o saldo atual (use 0,00 se estiver zerada).";
  return errors;
}
export const isAccountValid = (s) => Object.keys(accountErrors(s)).length === 0;

/** Cartão exige apelido, bandeira, 4 dígitos, fechamento e vencimento (R3, R3b); limite é opcional. */
export function cardErrors(s) {
  const c = s.card;
  const errors = {};
  if (!c.nickname.trim()) errors.nickname = "Dê um apelido ao cartão.";
  if (!BRAND_VALUES.has(c.brand)) errors.brand = "Escolha a bandeira.";
  if (!/^\d{4}$/.test(String(c.last4 ?? ""))) errors.last4 = "Informe 4 dígitos (se não souber, use 0000 e corrija depois em Cartões).";
  if (!isDay(c.closingDay)) errors.closingDay = "Dia de fechamento entre 1 e 31.";
  if (!isDay(c.dueDay)) errors.dueDay = "Dia de vencimento entre 1 e 31.";
  const limitStatus = moneyStatus(c.limit);
  if (limitStatus === "invalid") errors.limit = "Confira o limite.";
  return errors;
}
export const isCardValid = (s) => Object.keys(cardErrors(s)).length === 0;

export function incomeErrors(s) {
  const errors = {};
  if (s.income.kind === "fixed") {
    if (moneyStatus(s.income.amount) !== "ok") errors.amount = "Informe o valor que cai por mês.";
    if (!isDay(s.income.day)) errors.day = "Dia entre 1 e 31.";
  }
  return errors;
}
/** Valor da meta é opcional; se digitado, precisa ser legível. */
export function goalErrors(s) {
  const errors = {};
  if (s.goal.name && moneyStatus(s.goal.amount) === "invalid") errors.amount = "Confira o valor da meta.";
  return errors;
}
/** A etapa da meta foi respondida (escolheu uma ou "Nenhuma por enquanto"). */
export const isGoalAnswered = (s) => Boolean(s.goal.name) || s.goal.none === true;

/** R8: mínimo 1 categoria. */
export const isCategoriesValid = (s) => s.categories.length >= 1;

/** O passo atual permite avançar com os dados preenchidos? */
export function canAdvance(state) {
  switch (STEPS[state.step]) {
    case "motive":
      return isMotivesValid(state);
    case "account":
      return isAccountValid(state);
    case "card":
      if (state.card.hasCard === false) return true;
      return state.card.hasCard === true && isCardValid(state);
    case "income":
      return state.income.kind !== null && Object.keys(incomeErrors(state)).length === 0;
    case "goal":
      return isGoalAnswered(state) && Object.keys(goalErrors(state)).length === 0;
    case "categories":
      return isCategoriesValid(state);
    case "whatsapp":
    case "done":
      return true;
    default:
      return false;
  }
}

/* ─── Derivados: o que foi de fato preenchido ──────────────── */

const accountIncluded = (s) => !s.skipAll && !s.skipped.account && isAccountValid(s);
const cardIncluded = (s) => accountIncluded(s) && !s.skipped.card && s.card.hasCard === true && isCardValid(s);
const incomeIncluded = (s) =>
  !s.skipAll && !s.skipped.income && s.income.kind === "fixed" && Object.keys(incomeErrors(s)).length === 0;
/** A meta só é criada com nome e valor; sem valor ela fica só guardada na tela. */
const goalIncluded = (s) =>
  !s.skipAll &&
  !s.skipped.goal &&
  Boolean(s.goal.name) &&
  moneyStatus(s.goal.amount) === "ok";
const categoriesIncluded = (s) => !s.skipAll && !s.skipped.categories && s.categories.length >= 1;

/* ─── Resumo (passo 7) ─────────────────────────────────────── */

/** Eco de dinheiro digitado: "1500" → "R$ 1.500,00". Ilegível: devolve o texto como foi digitado. */
export const brl = (text) => {
  const raw = String(text ?? "").trim();
  const n = moneyStatus(raw) === "ok" ? parseMoneyInputFor(raw, BASE_CURRENCY) : null;
  return (n !== null && formatMoneyPlainSpace(n, BASE_CURRENCY)) || `R$ ${raw}`;
};
const label = (list, key, prop = "value") => list.find((x) => x[prop] === key)?.label ?? "";

/** Linhas do resumo. `done` = o item foi de fato configurado (R9: pulado nunca vira "criado"). */
export function summaryRows(state) {
  const rows = [];

  if (accountIncluded(state)) {
    const a = state.account;
    rows.push({ key: "account", label: "Conta", value: `${a.name.trim()} · ${label(ACCOUNT_TYPES, a.type)}`, done: true });
  } else rows.push({ key: "account", label: "Conta", value: LATER_TEXT, done: false });

  if (cardIncluded(state)) {
    const c = state.card;
    rows.push({ key: "card", label: "Cartão", value: `${c.nickname.trim()} · final ${c.last4}`, done: true });
  } else rows.push({ key: "card", label: "Cartão", value: LATER_TEXT, done: false });

  if (incomeIncluded(state)) {
    rows.push({ key: "income", label: "Renda", value: `${brl(state.income.amount)} por mês, dia ${Number(state.income.day)}`, done: true });
  } else if (!state.skipAll && !state.skipped.income && state.income.kind === "varies") {
    rows.push({ key: "income", label: "Renda", value: "Renda variável", done: true });
  } else rows.push({ key: "income", label: "Renda", value: LATER_TEXT, done: false });

  if (goalIncluded(state)) {
    rows.push({ key: "goal", label: "Meta", value: `${state.goal.name}: ${brl(state.goal.amount)}`, done: true });
  } else if (!state.skipAll && !state.skipped.goal && state.goal.name) {
    rows.push({ key: "goal", label: "Meta", value: `${state.goal.name} · ${GOAL_AMOUNT_LATER_TEXT}`, done: true });
  } else if (!state.skipAll && !state.skipped.goal && state.goal.none) {
    rows.push({ key: "goal", label: "Meta", value: NO_GOAL_TEXT, done: false });
  } else rows.push({ key: "goal", label: "Meta", value: LATER_TEXT, done: false });

  if (categoriesIncluded(state)) {
    const names = state.categories.map((id) => label(CATEGORY_OPTIONS, id, "id")).filter(Boolean);
    rows.push({ key: "categories", label: "Categorias", value: names.join(", "), done: true });
  } else rows.push({ key: "categories", label: "Categorias", value: DEFAULT_CATEGORIES_TEXT, done: false });

  if (!state.skipAll && state.whatsappActive) {
    rows.push({ key: "whatsapp", label: "WhatsApp", value: "Conectado", done: true });
  } else rows.push({ key: "whatsapp", label: "WhatsApp", value: LATER_TEXT, done: false });

  return rows;
}

/* ─── Contrato com a camada B ──────────────────────────────── */

/** `ConversationalOnboardingData` (00-contract.md). Dinheiro segue como o usuário digitou. */
export function toSubmitData(state) {
  const account = accountIncluded(state)
    ? { name: state.account.name.trim(), type: state.account.type, balance: state.account.balance.trim() }
    : null;

  const card = cardIncluded(state)
    ? {
        nickname: state.card.nickname.trim(),
        brand: state.card.brand,
        last4: state.card.last4,
        closingDay: Number(state.card.closingDay),
        dueDay: Number(state.card.dueDay),
        limit: moneyStatus(state.card.limit) === "ok" ? state.card.limit.trim() : "",
      }
    : null;

  let income = { kind: "skip" };
  if (!state.skipAll && !state.skipped.income) {
    if (incomeIncluded(state)) {
      income = { kind: "fixed", amount: state.income.amount.trim(), day: Number(state.income.day) };
    } else if (state.income.kind === "varies") {
      income = { kind: "varies" };
    }
  }

  const goal = goalIncluded(state) ? { name: state.goal.name, amount: state.goal.amount.trim() } : null;

  return {
    firstName: state.firstName,
    skipAll: Boolean(state.skipAll),
    motives: state.motives.filter((k) => MOTIVE_KEYS.has(k)),
    account,
    card,
    income,
    goal,
    categories: categoriesIncluded(state) ? state.categories.filter((id) => CATEGORY_IDS.has(id)) : [],
  };
}

/** Rótulo do contador do cabeçalho: "n/8" ou "Pronto". */
export function stepCounterLabel(step) {
  return step >= STEP_COUNT ? "Pronto" : `${step}/${STEP_COUNT}`;
}

const INVITE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** E-mail do convite da tela final: "empty" (nada digitado), "ok" ou "invalid". */
export const inviteEmailStatus = (text) => {
  const raw = String(text ?? "").trim();
  if (!raw) return "empty";
  return INVITE_EMAIL_RE.test(raw) ? "ok" : "invalid";
};
