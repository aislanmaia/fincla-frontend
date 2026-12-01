/** Step the suggested limit is rounded UP to, in whole currency units. */
export const SUGGESTION_STEP = 50;

/**
 * The suggested monthly limit for a NEW budget: the category's 3-month average rounded UP to the next
 * multiple of 50. Returns a canonical money `{amount, currency}`, or `null` when there is nothing to
 * suggest (no average, unreadable, not positive, or in another currency than the budget will be in).
 * Absence is never turned into zero.
 */
export function suggestedLimitFromAverage(average, currency) {
  if (!average || average.amount == null || average.amount === "") return null;
  const value = Number(average.amount);
  if (!Number.isFinite(value) || value <= 0) return null;
  if (currency && average.currency !== currency) return null;
  const cents = Math.round(value * 100);
  const stepCents = SUGGESTION_STEP * 100;
  const rounded = Math.ceil(cents / stepCents) * stepCents;
  return { amount: (rounded / 100).toFixed(2), currency: average.currency };
}

const keyOf = (tagId, currency) => `${tagId}|${currency}`;

/**
 * `tag_id|currency -> Money` with the 3-month average the overview alerts already carry (the server computes
 * it per category AND currency, so a USD entry must never replace a BRL one). Only categories the server
 * found an average for are present.
 */
export function averagesFromAlerts(response) {
  const map = new Map();
  const put = (tagId, money) => {
    if (!tagId || !money?.currency) return;
    const key = keyOf(tagId, money.currency);
    if (!map.has(key)) map.set(key, money);
  };
  for (const alert of response?.alerts ?? []) {
    const tagId = alert.category?.tag_id;
    // The alert's own trend figure first (it is the one the alert shows), then the budget's.
    put(tagId, alert.trend?.average);
    put(tagId, alert.budget?.average);
    for (const row of alert.on_track_categories ?? []) put(row?.category?.tag_id, row?.average);
  }
  return map;
}

/** The average of a category in a given currency, or `null` (absence, never zero). */
export function averageFor(map, tagId, currency) {
  return map.get(keyOf(tagId, currency)) ?? null;
}
