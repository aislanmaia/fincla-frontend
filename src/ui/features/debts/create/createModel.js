/**
 * Regras puras dos cadastros de dívida (SPEC-telas B4 R-CR1–R-CR9 e B5 R-CC1–R-CC8), sem React.
 *
 * Dinheiro que vai ao BE sai como texto decimal com as casas da moeda (R-M10); ausência é `null`/ausente, nunca zero
 * (R-G1). Datas são civis (`YYYY-MM-DD`); “hoje” vem de `localToday` (nunca `toISOString`).
 */
import { currencyInfo } from "../../../money/currencyRegistry.js";
import { moneyInputStatus, parseMoneyInputFor } from "../../../money/moneyInput.js";
import { fmtDate } from "../model/debtFormat.js";
import { GENERIC_SAVE_ERROR } from "../model/debtMessages.js";

// ---------------------------------------------------------------- tipo (R-CR1, R-CR2)

/** R-CR1 + CR1: tipo → `product_type`, apoio do rápido e nome sugerido (R-CR2). */
export const QUICK_TYPES = Object.freeze([
  { key: "personal_loan", label: "Empréstimo", hint: "pessoal, na financeira ou no banco", suggestedName: "Empréstimo pessoal" },
  { key: "payroll_loan", label: "Consignado", hint: "desconta no salário", suggestedName: "Consignado" },
  { key: "vehicle_loan", label: "Financiamento de veículo", hint: null, suggestedName: "Financiamento do carro" },
  { key: "mortgage", label: "Financiamento de imóvel", hint: null, suggestedName: "Financiamento do imóvel" },
  { key: "other", label: "Outra dívida", hint: "com parente, acordo", suggestedName: "" },
]);

/** CC1: os mesmos tipos, com a sugestão de sistema onde a SPEC a escreve. */
export const COMPLETE_TYPES = Object.freeze(
  QUICK_TYPES.map((t) => ({
    ...t,
    hint: t.key === "vehicle_loan" ? "sugere Tabela Price, parcela mensal" : t.key === "mortgage" ? "sugere SAC, parcela mensal" : null,
  })),
);

export const typeByKey = (key) => QUICK_TYPES.find((t) => t.key === key) ?? null;

/** R-CR2: nome sugerido pelo tipo; “Outra dívida” → vazio. */
export const suggestedName = (productType) => typeByKey(productType)?.suggestedName ?? "";

/** CC4: sugestão de sistema pelo tipo (veículo → Price, imóvel → SAC); os demais, sem sugestão (o BE decide pelos `presets`). */
export const suggestedAmortization = (productType) => (productType === "mortgage" ? "sac" : productType === "vehicle_loan" ? "price" : null);

// ---------------------------------------------------------------- dinheiro e datas

/** Leitura de um campo de dinheiro: `{ status: "empty" | "invalid" | "ok", value: number | null }`. */
export function readMoney(text, currency = "BRL") {
  const status = moneyInputStatus(text, currency);
  if (status !== "ok") return { status, value: null };
  const value = parseMoneyInputFor(text, currency);
  return Number.isFinite(value) ? { status: "ok", value } : { status: "invalid", value: null };
}

const decimalsOf = (currency) => {
  const places = currencyInfo(currency).decimalPlaces;
  return Number.isInteger(places) && places >= 0 ? places : 2;
};

/** Texto decimal do fio (“612.40”) a partir de um número lido do campo. */
export const moneyWire = (value, currency = "BRL") => Number(value).toFixed(decimalsOf(currency));

const pad = (n) => String(n).padStart(2, "0");
const ymdOf = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const partsOf = (ymd) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd ?? ""));
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null;
};
const daysInMonth = (y, m) => new Date(y, m, 0).getDate();

/** `YYYY-MM-DD` real (dia que existe no calendário). */
export function isRealDate(ymd) {
  const p = partsOf(ymd);
  return Boolean(p) && p.m >= 1 && p.m <= 12 && p.d >= 1 && p.d <= daysInMonth(p.y, p.m);
}

/** Dia do mês de uma data civil, ou `null`. */
export const dayOfMonth = (ymd) => partsOf(ymd)?.d ?? null;

/** Soma `months` meses mantendo o dia da data original; dia que não existe no mês (31) cai no último dia (R-CR3). */
export function addMonthsKeepingDay(ymd, months) {
  const p = partsOf(ymd);
  if (!p) return null;
  const index = p.y * 12 + (p.m - 1) + months;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return ymdOf(y, m, Math.min(p.d, daysInMonth(y, m)));
}

/** R-CR5: a véspera de uma data (a recorrência adotada para nela). */
export function dayBefore(ymd) {
  const p = partsOf(ymd);
  if (!p) return null;
  const d = new Date(p.y, p.m - 1, p.d - 1);
  return ymdOf(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

/** `YYYY-MM-DD` de hoje + `days` na data local (nunca `toISOString`). */
export function addDays(ymd, days) {
  const p = partsOf(ymd);
  if (!p) return null;
  const d = new Date(p.y, p.m - 1, p.d + days);
  return ymdOf(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

// ---------------------------------------------------------------- total e última parcela (R-CR3)

/**
 * R-CR3: “{n} × {p} = {n·p}” e a última data. Conta em centavos inteiros (nada de ponto flutuante no total).
 * `null` enquanto os três não estão válidos.
 */
export function quickTotals({ installmentText, remainingText, nextDue, currency = "BRL" }) {
  const money = readMoney(installmentText, currency);
  const n = Number(String(remainingText ?? "").trim());
  if (money.status !== "ok" || money.value <= 0 || !Number.isInteger(n) || n < 1 || n > MAX_TERMS || !isRealDate(nextDue)) return null;
  const decimals = decimalsOf(currency);
  const unit = Math.round(money.value * 10 ** decimals);
  const totalUnits = unit * n;
  return {
    count: n,
    installment: moneyWire(money.value, currency),
    total: (totalUnits / 10 ** decimals).toFixed(decimals),
    lastDate: addMonthsKeepingDay(nextDue, n - 1),
  };
}

// ---------------------------------------------------------------- validação por passo (B4 §6 / B5 §6)

export const MAX_TERMS = 600;

export const VALIDATION = Object.freeze({
  type: "Escolha o tipo.",
  name: "Dê um nome para a dívida.",
  installment: "Digite o valor da parcela.",
  remaining: `Quantas faltam: de 1 a ${MAX_TERMS}.`,
  nextDue: "Escolha a data do próximo vencimento.",
  balance: "O saldo precisa ser maior que zero.",
  account: "Escolha de onde sai a parcela.",
  adoption: "Escolha uma das recorrências ou “Não é nenhuma destas”.",
  totalBelowRemaining: "O total não pode ser menor do que as parcelas que faltam.",
  // B5
  principal: "Digite o valor financiado.",
  firstDueAfterContract: "A 1ª parcela vem depois da data do contrato.",
  disbursement: "Escolha se o dinheiro caiu na conta.",
});

const positiveMoney = (text, currency) => {
  const read = readMoney(text, currency);
  return read.status === "ok" && read.value > 0;
};

const wholeIn = (text, min, max) => {
  const s = String(text ?? "").trim();
  if (!/^\d+$/.test(s)) return false;
  const n = Number(s);
  return n >= min && n <= max;
};

/** Mensagens de erro de cada campo do passo (vazio = passo válido). */
export function validateQuickStep(stepKey, state) {
  const { currency = "BRL" } = state;
  switch (stepKey) {
    case "type":
      return state.type ? {} : { type: VALIDATION.type };
    case "name":
      return String(state.name ?? "").trim() ? {} : { name: VALIDATION.name };
    case "balance": {
      if (state.dontKnowBalance) return {};
      const read = readMoney(state.balanceText, currency);
      if (read.status === "empty") return {};
      return read.status === "ok" && read.value > 0 ? {} : { balance: VALIDATION.balance };
    }
    case "installments": {
      const out = {};
      if (!positiveMoney(state.installmentText, currency)) out.installment = VALIDATION.installment;
      if (!wholeIn(state.remainingText, 1, MAX_TERMS)) out.remaining = VALIDATION.remaining;
      else if (String(state.totalText ?? "").trim() && Number(state.totalText) < Number(state.remainingText)) out.total = VALIDATION.totalBelowRemaining;
      else if (String(state.totalText ?? "").trim() && !wholeIn(state.totalText, 1, MAX_TERMS)) out.total = VALIDATION.remaining;
      if (!isRealDate(state.nextDue)) out.nextDue = VALIDATION.nextDue;
      return out;
    }
    case "account":
      return state.accountId ? {} : { account: VALIDATION.account };
    case "adoption":
      return state.adoption === undefined ? { adoption: VALIDATION.adoption } : {};
    default:
      return {};
  }
}

// ---------------------------------------------------------------- passos (R-CR6)

/**
 * R-CR6: os passos do cadastro rápido. O passo de recorrência só existe com candidata; a revisão é sempre a última.
 * O total muda ao vivo quando as candidatas chegam depois do passo 1.
 */
export function quickSteps({ hasCandidates }) {
  return ["type", "name", "balance", "installments", "account", ...(hasCandidates ? ["adoption"] : []), "review"];
}

export const QUICK_STEP_TITLES = Object.freeze({
  type: "Que tipo de dívida?",
  name: "Como você chama essa dívida?",
  balance: "Quanto falta pagar?",
  installments: "E as parcelas?",
  account: "De onde sai a parcela?",
  adoption: "Essa parcela já está cadastrada como recorrência?",
  review: "Confere?",
});

/** Título curto do celular quando a SPEC o escreve diferente (CR6). */
export const QUICK_STEP_TITLES_MOBILE = Object.freeze({ ...QUICK_STEP_TITLES, adoption: "Já está cadastrada como recorrência?" });

// ---------------------------------------------------------------- recorrência candidata (R-CR4, R-CR5)

/**
 * Motivo por candidata (R-CR4): o BE manda os códigos em `reasons`; a tela só os traduz.
 * “mesmo valor e mesmo dia” · “valor e dia parecidos” · com a categoria, ela entra na frase (“todo dia 5 · Financiamentos e dívidas · …”).
 */
export function candidateReason(candidate) {
  const reasons = candidate?.reasons ?? [];
  if (reasons.includes("same_amount") && reasons.includes("same_day")) return "mesmo valor e mesmo dia";
  if (reasons.includes("similar_amount") || reasons.includes("similar_day")) return "valor e dia parecidos";
  if (reasons.includes("same_amount") || reasons.includes("same_day")) return "mesmo valor e mesmo dia";
  return null;
}

/** Linha de apoio da candidata: “todo dia 5 · Financiamentos e dívidas · mesmo valor e mesmo dia”. */
export function candidateMeta(candidate) {
  const parts = [`todo dia ${candidate.day_of_month}`];
  if (candidate.category?.name) parts.push(candidate.category.name);
  const reason = candidateReason(candidate);
  if (reason) parts.push(reason);
  return parts.join(" · ");
}

// ---------------------------------------------------------------- corpos para o BE (E3, E4)

const trimmed = (text) => String(text ?? "").trim();

/** Campos comuns da prévia/gravação do rápido (B4 §4). */
export function quickBody(state) {
  const { currency = "BRL" } = state;
  const body = {
    entry_mode: "quick",
    name: trimmed(state.name),
    product_type: state.type,
    installment_amount: moneyWire(readMoney(state.installmentText, currency).value, currency),
    remaining_installments: Number(state.remainingText),
    next_due_date: state.nextDue,
    use_implied_rate: Boolean(state.useImpliedRate),
  };
  if (trimmed(state.totalText)) body.installments_total = Number(state.totalText);
  const balance = state.dontKnowBalance ? { status: "empty" } : readMoney(state.balanceText, currency);
  if (balance.status === "ok") {
    body.balance = moneyWire(balance.value, currency);
    body.balance_as_of = state.balanceDate;
  }
  return body;
}

/** E3 do rápido: o corpo da prévia (nada grava). */
export const quickPreviewBody = (state) => quickBody(state);

/** E4 do rápido: prévia + conta, modo de baixa, credor e a recorrência adotada. */
export function quickCreateBody(state) {
  const body = {
    ...quickBody(state),
    payment_account_id: state.accountId,
    settlement_mode: state.settlementMode === "confirm" ? "confirm" : "auto",
  };
  if (trimmed(state.counterparty)) body.counterparty_name = trimmed(state.counterparty);
  if (state.currency) body.currency = state.currency;
  if (state.adoption) body.adopt_series_id = state.adoption;
  return body;
}

// ---------------------------------------------------------------- oferta de taxa (R-CR7, R-CR8, R-CR9)

export const NO_RATE_FOUND = "Com esses números o Fincla não achou uma taxa. Confira o saldo e a parcela.";

/** Há saldo informado (a oferta só existe com saldo + parcela + n). */
export const hasBalance = (state) => !state.dontKnowBalance && readMoney(state.balanceText, state.currency ?? "BRL").status === "ok";

/** Linha “Recorrência “X” para em 04/01/2027” (CR7). */
export const adoptionStopText = (candidate, nextDue) => `“${candidate.description}” para em ${fmtDate(candidate.stops_on ?? dayBefore(nextDue))}`;

// ---------------------------------------------------------------- erros de gravação (B4 §5)

export const CREATE_FAILED = "Não foi possível cadastrar. Tente de novo.";

/** A mensagem do código (C-Erros) ou “Não foi possível cadastrar. Tente de novo.”. */
export const createErrorText = (message) => (!message || message === GENERIC_SAVE_ERROR ? CREATE_FAILED : message);
