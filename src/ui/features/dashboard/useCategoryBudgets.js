import { useEffect, useState } from "react";
import { BUDGETS_CHANGED_EVENT, listBudgets } from "../../../api/budgets";
import { parseLocalYmd } from "./dashboardDateRange.js";

/**
 * O `amount` do orçamento (fincla-api#582) é o limite efetivo do MÊS CORRENTE, e o gasto
 * dele também é o de hoje. Só faz sentido ao lado de um período que seja este mês.
 */
export function isCurrentCalendarMonth(range, today = new Date()) {
  if (!range?.start || !range?.end) return false;
  const start = parseLocalYmd(range.start);
  const end = parseLocalYmd(range.end);
  if (!start || !end) return false;
  const same = (d) => d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth();
  return start.getDate() === 1 && same(start) && same(end);
}

/**
 * Limite mensal por categoria: `Map<tagId, { amount, currency, id }>`.
 * Falha ou período fora do mês corrente = mapa vazio (nenhum limite inventado).
 */
export function useCategoryBudgets({ organizationId, enabled }) {
  const [limits, setLimits] = useState(() => new Map());
  useEffect(() => {
    if (!organizationId || !enabled) {
      setLimits(new Map());
      return undefined;
    }
    let cancelled = false;
    const load = () => {
      listBudgets(organizationId, "monthly", true)
        .then((res) => {
          if (cancelled) return;
          const next = new Map();
          for (const b of res.budgets ?? []) {
            const amount = Number(b.amount);
            if (b.is_active === false || b.period_type !== "monthly" || !b.tag_id) continue;
            if (!Number.isFinite(amount) || amount <= 0) continue;
            next.set(String(b.tag_id), { amount, currency: b.currency ?? null, id: b.id ?? null });
          }
          setLimits(next);
        })
        .catch(() => {
          if (!cancelled) setLimits(new Map());
        });
    };
    load();
    window.addEventListener(BUDGETS_CHANGED_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(BUDGETS_CHANGED_EVENT, load);
    };
  }, [organizationId, enabled]);
  return limits;
}
