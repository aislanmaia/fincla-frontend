import { toCents, fmtCents, monthName, monthShort, compareInvoice } from "./format.js";

const MIN_BAR_PCT = 10;
export const EMPTY_TEXT = "Nenhuma compra parcelada neste cartão.";
export const MORE_AFTER_TEXT = "Há mais parcelas depois deste gráfico. Ver em Compromissos";

/**
 * N26: "Parcelas que ainda vêm" — uma barra por FATURA (mês do fechamento) da aberta em diante, com `installments_amount` > 0.
 * Nunca lê `monthly_breakdown` (agrupa por vencimento). Altura = valor / máximo (mínimo 10%).
 * `lastInvoice` = `future_installments.last_invoice`; além da última entrada do gráfico, aponta para Compromissos (T146).
 * `byInvoice` ausente → null (ainda não se sabe; nunca "vazio").
 */
export function upcomingBars(byInvoice, { currency, lastInvoice = null } = {}) {
  if (!Array.isArray(byInvoice)) return null;
  const start = byInvoice.findIndex((x) => x.status === "open" || x.status === "forecast");
  const entries = start < 0 ? [] : byInvoice.slice(start);
  const current = entries.find((x) => x.status === "open") ?? null;
  const rows = [];
  let hasUnknown = false;
  for (const x of entries) {
    const cents = toCents(x.installments_amount);
    if (cents == null) hasUnknown = true;
    else if (cents > 0) rows.push({ x, cents });
  }
  const max = Math.max(0, ...rows.map((r) => r.cents));
  const bars = rows.map(({ x, cents }) => ({
    year: x.invoice.year,
    month: x.invoice.month,
    label: monthShort(x.invoice.month),
    cents,
    heightPct: Math.max(MIN_BAR_PCT, (cents / max) * 100),
    isCurrent: x.status === "open",
    valueText: fmtCents(cents, currency),
  }));
  const last = byInvoice[byInvoice.length - 1]?.invoice;
  const currentCents = current ? toCents(current.installments_amount) : null;
  return {
    // Celular (prancha 04/12): "Nesta fatura ({mês})" e "Até a última parcela" (soma das barras do gráfico). Valor desconhecido → null (nunca zero).
    current: current && currentCents != null ? { month: current.invoice.month, year: current.invoice.year, cents: currentCents, text: fmtCents(currentCents, currency) } : null,
    totalCents: hasUnknown || rows.length === 0 ? null : rows.reduce((sum, r) => sum + r.cents, 0),
    totalText: hasUnknown || rows.length === 0 ? null : fmtCents(rows.reduce((sum, r) => sum + r.cents, 0), currency),
    bars,
    empty: bars.length === 0 && !hasUnknown,
    emptyText: bars.length === 0 && !hasUnknown ? EMPTY_TEXT : null,
    hasUnknown,
    currentLabel: current ? `Fatura de ${monthName(current.invoice.month)} · atual ${fmtCents(toCents(current.installments_amount), currency)}` : null,
    moreAfter: lastInvoice && last && compareInvoice(lastInvoice, last) > 0 ? MORE_AFTER_TEXT : null,
  };
}
