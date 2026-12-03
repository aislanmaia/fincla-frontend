import { describeFilterChange } from "../transactions/filters/describeFilterChange.js";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const dayLabel = (ymd) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;

/**
 * O que o desfazer/refazer do Lançamentos vai fazer, dito por extenso. Os filtros comuns usam o
 * mesmo texto de /transactions; recorte de tipo, semana, fatura e cartão (que só existem aqui) são
 * descritos por este módulo.
 */
export function describeLedgerChange(atual, destino, verbo, { categorias = {}, kindLabels = {} } = {}) {
  if (!same(atual.filter, destino.filter)) return describeFilterChange(atual.filter, destino.filter, verbo, { categorias });
  const back = verbo === "Refazer" ? "vai para" : "volta para";
  if (atual.kind !== destino.kind) {
    return destino.kind ? `${verbo}: ${verbo === "Refazer" ? "aplicar" : "trazer de volta"} ${kindLabels[destino.kind] ?? destino.kind}` : `${verbo}: remover ${kindLabels[atual.kind] ?? atual.kind}`;
  }
  if (!same(atual.week, destino.week)) {
    return destino.week ? `${verbo}: ${verbo === "Refazer" ? "aplicar" : "trazer de volta"} a semana de ${dayLabel(destino.week.from)}` : `${verbo}: remover a semana de ${dayLabel(atual.week.from)}`;
  }
  if (atual.cardScope !== destino.cardScope) return `${verbo}: Cartão ${back} ${destino.cardScope === "all" ? "todos os cartões" : "este cartão"}`;
  if (atual.timeMode !== destino.timeMode || !same(atual.invoiceKeys, destino.invoiceKeys)) return `${verbo}: recorte de tempo ${back} ${destino.timeMode === "invoice" ? "a fatura anterior" : "o período"}`;
  return `${verbo}: voltar ao filtro anterior`;
}

/** Último dia da semana (a semana da API começa em `from` e tem 7 dias). */
export function weekEnd(from) {
  const [y, m, d] = from.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 6)).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------------------------------------------------
// Extrato (FE-T07): a pilha de filtros "↶ Desfazer" / "↷ Refazer" (N35, EX.24)
// ---------------------------------------------------------------------------------------------------------------------

/** Filtros por clique (categoria e semana somam). `week` = { from, to }; `last` = o que foi clicado por último. */
export const NO_FILTERS = Object.freeze({ categoryId: null, week: null, last: null });

export const createFilterHistory = (present = NO_FILTERS) => ({ past: [], present, future: [] });

/** Um passo novo: vai para a pilha de desfazer e ESVAZIA a de refazer. Passo igual ao atual não conta. */
export function pushFilters(history, next) {
  if (same(history.present, next)) return history;
  return { past: [...history.past, history.present], present: next, future: [] };
}

export function undoFilters(history) {
  if (history.past.length === 0) return history;
  return { past: history.past.slice(0, -1), present: history.past.at(-1), future: [history.present, ...history.future] };
}

export function redoFilters(history) {
  if (history.future.length === 0) return history;
  return { past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1) };
}

/** N35: clicar de novo na categoria ou na semana já escolhida a tira. */
export function toggleCategory(filters, categoryId) {
  return filters.categoryId === categoryId ? { ...filters, categoryId: null, last: null } : { ...filters, categoryId, last: "category" };
}
export function toggleWeek(filters, week) {
  return filters.week?.from === week.from && filters.week?.to === week.to ? { ...filters, week: null, last: null } : { ...filters, week: { from: week.from, to: week.to }, last: "week" };
}
/** "Limpar N" tira os filtros por clique (a fatura e a busca ficam). */
export const clearClickFilters = () => NO_FILTERS;
export const clickFilterCount = (filters) => (filters.categoryId ? 1 : 0) + (filters.week ? 1 : 0);

const pad2 = (n) => String(n).padStart(2, "0");
/** "02–08/11" (mesmo mês) ou "31/10–01/11": o texto do chip "Semana …" (EX.22). */
export function weekRangeLabel(from, to) {
  const [, m1, d1] = from.split("-");
  const [, m2, d2] = to.split("-");
  return m1 === m2 ? `${pad2(d1)}–${pad2(d2)}/${m2}` : `${pad2(d1)}/${m1}–${pad2(d2)}/${m2}`;
}
