import { useEffect, useState } from "react";
import { getOverviewAlerts } from "../../../api/overviewAlerts";
import { todayLocalYmd } from "../../data/transactionsAdapter.js";
import { averagesFromAlerts } from "./budgetAverageSuggestion.js";

const EMPTY = { orgId: null, ready: false, averages: new Map() };

/**
 * The per-category 3-month averages the overview alerts endpoint exposes (`GET /v1/overview/alerts`).
 * Same figure as "Sua média dos últimos 3 meses" in the alert. A failed read is "no averages" (ready, empty):
 * the form then simply has no suggestion.
 */
export function useCategoryAverages({ organizationId, enabled = true }) {
  const [state, setState] = useState(EMPTY);
  useEffect(() => {
    if (!enabled || !organizationId) {
      setState(EMPTY);
      return undefined;
    }
    let cancelled = false;
    getOverviewAlerts(organizationId, todayLocalYmd()).then(
      (res) => !cancelled && setState({ orgId: organizationId, ready: true, averages: averagesFromAlerts(res) }),
      () => !cancelled && setState({ orgId: organizationId, ready: true, averages: new Map() }),
    );
    return () => { cancelled = true; };
  }, [enabled, organizationId]);
  const current = state.orgId === organizationId ? state : EMPTY;
  return { ready: !enabled || current.ready, averages: current.averages };
}
