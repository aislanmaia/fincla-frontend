import { toCents, currencyOf, fmtCents, ABSENT, plural } from "./format.js";

/**
 * N9: total por moeda. `items` = [{ amount, currency }]. Nunca soma moedas; valor ausente (`null`) fica FORA da soma
 * (nunca vira 0) e marca o total como incompleto; item sem moeda não pode ser colocado em nenhuma fatia.
 * Fatias: moeda base primeiro, depois alfabética.
 * @returns {{ slices: {currency: string, cents: number}[], incomplete: number, empty: boolean }}
 */
export function totalsByCurrency(items, { base = null } = {}) {
  const sums = new Map();
  const incompleteOwners = new Set();
  let anonymous = 0;
  for (const item of items ?? []) {
    const cents = toCents(item?.amount);
    const currency = currencyOf(item?.amount, item?.currency);
    if (cents == null || !currency) {
      // Conta cartões distintos (`owner`), não faturas; sem `owner`, cada item é um.
      incompleteOwners.add(item?.owner ?? `anon-${anonymous++}`);
      continue;
    }
    sums.set(currency, (sums.get(currency) ?? 0) + cents);
  }
  const slices = [...sums].map(([currency, cents]) => ({ currency, cents }));
  slices.sort((a, b) => (a.currency === base ? -1 : b.currency === base ? 1 : a.currency.localeCompare(b.currency)));
  return { slices, incomplete: incompleteOwners.size, empty: slices.length === 0 };
}

/** "R$ 3.119,19 + US$ 312,40"; vazio → "—"; incompleto → "… · 1 cartão sem valor" (T139). */
export function formatTotals(totals) {
  if (!totals || totals.empty) return ABSENT;
  const text = totals.slices.map((s) => fmtCents(s.cents, s.currency)).join(" + ");
  return totals.incomplete > 0 ? `${text} · ${plural(totals.incomplete, "cartão", "cartões")} sem valor` : text;
}
