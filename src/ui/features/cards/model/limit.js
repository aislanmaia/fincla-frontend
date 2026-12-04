import { toCents, currencyOf, fmtCents, monthName } from "./format.js";

/**
 * N4: estado do limite do cartão. Nunca `available_limit` (o BE trava em 0). Centavos inteiros.
 * `sem-limite` (limite null/0) · `desconhecido` (usado null) · `conferir` (usado > limite) · `ok`.
 */
export function limitState(card) {
  const limitCents = toCents(card?.credit_limit);
  const usedCents = toCents(card?.used_limit);
  const currency = card?.currency || currencyOf(card?.credit_limit) || currencyOf(card?.used_limit) || null;
  const base = { currency, limitCents, usedCents, freeCents: null, excessCents: null };
  if (limitCents == null || limitCents === 0) return { ...base, state: "sem-limite" };
  if (usedCents == null) return { ...base, state: "desconhecido" };
  if (usedCents > limitCents) return { ...base, state: "conferir", excessCents: usedCents - limitCents };
  return { ...base, state: "ok", freeCents: limitCents - usedCents };
}

/** Selo "Atenção" a partir daqui (regra de produção); nunca vermelho (T106). */
export const LIMIT_ATTENTION_PERCENT = 70;

/** N5: percentual usado (inteiro) — só em `ok`. */
export function usagePercent(s) {
  if (s?.state !== "ok") return null;
  const percent = Math.round((s.usedCents * 100) / s.limitCents);
  return { percent, attention: percent >= LIMIT_ATTENTION_PERCENT };
}

/** N6: a linha do limite (completa e curta, para a carteira). */
export function limitLine(s) {
  switch (s?.state) {
    case "ok": {
      const free = fmtCents(s.freeCents, s.currency);
      return {
        text: `Limite: ${free} livres de ${fmtCents(s.limitCents, s.currency)} · conta esta fatura e as parcelas que ainda vêm`,
        short: `${free} livres`,
        bar: { percent: usagePercent(s).percent, tone: "card" },
        dot: false,
      };
    }
    case "conferir":
      return { text: "Limite: conferir", short: "Limite: conferir", bar: { percent: 100, tone: "amber" }, dot: true };
    case "sem-limite":
      return { text: "Limite não informado · Informar limite", short: "Limite não informado", bar: null, dot: false };
    default:
      return { text: "Limite: —", short: "Limite: —", bar: null, dot: false };
  }
}

/** N7: detalhe do "Limite: conferir". `oldestClosed` = {year, month} da fechada/vencida mais antiga, se houver. */
export function limitConferirDetail(s, { oldestClosed = null } = {}) {
  if (s?.state !== "conferir") return null;
  return {
    text: `Os lançamentos passam ${fmtCents(s.excessCents, s.currency)} do limite cadastrado (${fmtCents(s.limitCents, s.currency)}). Confira o limite ou se alguma fatura já foi paga.`,
    markPaidLabel: oldestClosed ? `Marcar fatura de ${monthName(oldestClosed.month)} como paga` : null,
    editLabel: "Editar limite",
  };
}

/**
 * N8: parcelas futuras = Σ `remaining_balance.series[].remaining_amount` − Σ `installments_amount` das faturas
 * não pagas até a aberta (inclusive; as "forecast" ficam de fora). `null` se algo não é conhecido.
 */
export function futureInstallmentsCents({ remainingBalance, byInvoice }) {
  if (!remainingBalance || remainingBalance.complete === false || !Array.isArray(byInvoice)) return null;
  let total = 0;
  for (const s of remainingBalance.series ?? []) {
    const c = toCents(s.remaining_amount);
    if (c == null) return null;
    total += c;
  }
  for (const e of byInvoice) {
    if (e.status === "forecast" || e.status === "paid") continue;
    const c = toCents(e.installments_amount);
    if (c == null) return null;
    total -= c;
  }
  return total;
}

/**
 * N8: composição do uso. Só existe se vencidas + aberta + parcelas = `used_limit` em centavos; senão `null` (fica só a N6).
 * `overdueCents` = lista (vazia = nenhuma vencida); um elemento `null` = valor desconhecido.
 */
export function usageComposition({ usedCents, overdueCents, openCents, futureCents, currency }) {
  if (usedCents == null || openCents == null || futureCents == null || !Array.isArray(overdueCents) || overdueCents.some((c) => c == null)) return null;
  const overdue = overdueCents.reduce((a, c) => a + c, 0);
  if (overdue + openCents + futureCents !== usedCents) return null;
  // `rows`: a mesma composição em linhas "rótulo · valor" (só as partes > 0), para a gaveta de avisos e a folha do limite.
  const rows = [
    ...(overdue > 0 ? [{ label: overdueCents.length > 1 ? "Faturas vencidas" : "Fatura vencida", value: fmtCents(overdue, currency) }] : []),
    ...(openCents > 0 ? [{ label: "Fatura aberta", value: fmtCents(openCents, currency) }] : []),
    ...(futureCents > 0 ? [{ label: "Parcelas das próximas faturas", value: fmtCents(futureCents, currency) }] : []),
  ];
  if (overdueCents.length === 0) {
    return { rows, text: `Esta fatura (${fmtCents(openCents, currency)}) + parcelas das próximas (${fmtCents(futureCents, currency)}).` };
  }
  return { rows, text: `${fmtCents(overdue, currency)} vencida + ${fmtCents(openCents, currency)} aberta + ${fmtCents(futureCents, currency)} de parcelas` };
}
