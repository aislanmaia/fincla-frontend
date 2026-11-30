/**
 * Dinheiro do período com mais de uma moeda (ADR-0001 da API: conversão nunca é persistida).
 *
 * Um total convertido só aparece com RECIBO — a cotação e a data que o produziram. Sem cotação o
 * total é `null` e a tela mostra as moedas lado a lado ("R$ X + US$ Y"): nunca zero, nunca só a
 * fatia da moeda base. Funções puras; a tela só escreve o que sai daqui.
 */
import { consolidationReceipt } from "../accounts/accountMeta.js";

const num = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/** Junta os recibos de várias respostas num só, sem repetir o par de moedas (a primeira data vence). */
export function mergeConsolidations(...list) {
  const seen = new Set();
  const rates = [];
  let target = null;
  for (const c of list) {
    if (!c) continue;
    target = target ?? c.target_currency ?? null;
    for (const r of c.rates ?? []) {
      const key = `${r.base}/${r.quote}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rates.push(r);
    }
  }
  return target === null && rates.length === 0 ? null : { target_currency: target, rates };
}

/** O recibo só com os pares que envolvem `currencies` (as moedas de fato presentes no número). */
export function filterConsolidation(consolidation, currencies) {
  if (!consolidation) return null;
  // O lado estrangeiro do par decide: a moeda base está em toda despesa e não prova que a cotação foi usada.
  const target = consolidation.target_currency;
  const rates = (consolidation.rates ?? []).filter((r) => currencies.has(r.base === target ? r.quote : r.base));
  return { ...consolidation, rates };
}

/** As moedas em que houve DESPESA líquida no período, ou `null` se o resumo não diz (sem `result_by_currency`). */
function expenseCurrencies(summary) {
  const list = summary?.result_by_currency;
  if (!Array.isArray(list) || list.length === 0) return null;
  const out = new Set();
  for (const r of list) {
    const expenses = num(r.total_expenses);
    if (r.currency && expenses !== null && expenses - (num(r.total_refunds) ?? 0) > 0) out.add(r.currency);
  }
  return out;
}

/**
 * @param {object | null} summary  resumo do período (`/transactions/summary`, já desembrulhado)
 * @returns {{
 *   totalsKnown: boolean,
 *   receipt: string | null,
 *   expenseReceipt: string | null,
 *   split: { currency: string, income: number, expenses: number, result: number }[] | null,
 * }}
 *  - `receipt`: só com total convertido de verdade (cotação usada) — a frase "Convertido com 1 USD = R$ … (data)";
 *  - `expenseReceipt`: o mesmo, só com os pares das moedas em que houve DESPESA (frase do topo, ritmo, detalhe do ritmo):
 *    uma cotação que só converteu receita não produziu o gasto;
 *  - `split`: o resultado de cada moeda, SEM conversão, só quando o total não existe (`null` na API).
 */
export function periodMoneyView(summary, baseCurrency = null) {
  const totalsKnown = Boolean(summary) && summary.total_income != null && summary.total_expenses != null;
  if (totalsKnown) {
    const spent = expenseCurrencies(summary);
    const expenseConsolidation = spent ? filterConsolidation(summary.consolidation, spent) : summary.consolidation;
    return { totalsKnown, receipt: consolidationReceipt(summary.consolidation), expenseReceipt: consolidationReceipt(expenseConsolidation), split: null };
  }
  const rows = [];
  for (const r of summary?.result_by_currency ?? []) {
    const income = num(r.total_income);
    const expenses = num(r.total_expenses);
    const result = num(r.balance);
    if (!r.currency || income === null || expenses === null || result === null) return { totalsKnown, receipt: null, expenseReceipt: null, split: null };
    rows.push({ currency: r.currency, income, expenses: Math.max(0, expenses - (num(r.total_refunds) ?? 0)), result });
  }
  rows.sort((a, b) => (a.currency === baseCurrency ? -1 : b.currency === baseCurrency ? 1 : a.currency.localeCompare(b.currency)));
  return { totalsKnown, receipt: null, expenseReceipt: null, split: rows.length > 1 ? rows : null };
}
