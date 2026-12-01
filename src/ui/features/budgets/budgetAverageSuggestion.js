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

/**
 * `tag_id -> Money` with the 3-month average the overview alerts already carry, so "Novo orçamento"
 * suggests the same figure the alert shows. Only categories the server found an average for are present.
 */
export function averagesFromAlerts(response) {
  const map = new Map();
  for (const alert of response?.alerts ?? []) {
    const tagId = alert.category?.tag_id;
    const trendAverage = alert.trend?.average;
    if (tagId && trendAverage) map.set(tagId, trendAverage);
    else if (tagId && alert.budget?.average) map.set(tagId, alert.budget.average);
    for (const row of alert.on_track_categories ?? []) {
      if (row?.category?.tag_id && row.average) map.set(row.category.tag_id, row.average);
    }
  }
  return map;
}
