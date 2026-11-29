import { useEffect, useState } from "react";
import { listBudgets } from "../../../api/budgets";

/** Os `count` meses ANTERIORES ao de `asOfDate` ("2026-11-20"), do mais antigo ao mais recente: ["2026-08-01", ...]. */
export function previousMonthStarts(asOfDate, count = 3) {
  const match = /^(\d{4})-(\d{2})/.exec(String(asOfDate ?? ""));
  if (!match) return [];
  let y = Number(match[1]);
  let m = Number(match[2]);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    m -= 1;
    if (m === 0) { m = 12; y -= 1; }
    out.unshift(`${y}-${String(m).padStart(2, "0")}-01`);
  }
  return out;
}

/**
 * "Seus últimos meses em X" (detalhe B): o gasto de cada um dos 3 meses anteriores pela REGRA DO ORÇAMENTO
 * (a mesma do "Gasto" do aviso), lido de `GET /v1/budgets?today=<mês>`. Mês em que o orçamento não existia
 * (ou a leitura falhou) não vira barra: nada de zero inventado. `rows` = `[{ month: "2026-08", spent }]`.
 */
export function useBudgetHistory({ organizationId, tagId, asOfDate, enabled }) {
  const [state, setState] = useState({ rows: [], loaded: false });
  useEffect(() => {
    const months = previousMonthStarts(asOfDate);
    if (!enabled || !organizationId || !tagId || months.length === 0) {
      setState({ rows: [], loaded: false });
      return undefined;
    }
    let cancelled = false;
    setState({ rows: [], loaded: false });
    Promise.all(
      months.map((start) =>
        listBudgets(organizationId, "monthly", true, start)
          .then((res) => {
            const row = (res.budgets ?? []).find((b) => String(b.tag_id) === String(tagId) && b.period_type === "monthly");
            const spent = row ? Number(row.spent_amount) : NaN;
            return Number.isFinite(spent) ? { month: start.slice(0, 7), spent } : null;
          })
          .catch(() => null),
      ),
    ).then((rows) => {
      if (!cancelled) setState({ rows: rows.filter(Boolean), loaded: true });
    });
    return () => { cancelled = true; };
  }, [organizationId, tagId, asOfDate, enabled]);
  return state;
}
