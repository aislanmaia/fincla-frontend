import { useEffect, useState } from "react";
import { getRecurringProjection } from "../../../api/recurringSeries";
import { buildUpcomingRows, upcomingWindow } from "./upcomingWindow.js";

/**
 * Despesas recorrentes dos próximos 14 dias, direto da projeção (todas as ocorrências da
 * janela, não só a próxima de cada série). Independe do período escolhido na Visão Geral.
 *
 * `rows`: `undefined` = carregando, `null` = indisponível, `[]` = sabemos e não há nada.
 */
export function useUpcomingRecurrences({ organizationId, refreshKey = 0 }) {
  // `org` junto: linhas de outra organização nunca aparecem enquanto as novas não chegam.
  const [state, setState] = useState({ org: null, rows: undefined });
  const today = upcomingWindow().start;
  useEffect(() => {
    if (!organizationId) {
      setState({ org: null, rows: null });
      return undefined;
    }
    let cancelled = false;
    const window = upcomingWindow();
    getRecurringProjection(organizationId, window.start, window.end)
      .then((res) => {
        if (!cancelled) setState({ org: organizationId, rows: buildUpcomingRows(res.items, window) });
      })
      // Recarga que falha mantém o que já se sabe; só a primeira falha vira "indisponível".
      .catch(() => {
        if (!cancelled) setState((prev) => (prev.org === organizationId ? prev : { org: organizationId, rows: null }));
      });
    return () => { cancelled = true; };
  }, [organizationId, refreshKey, today]);
  return state.org === organizationId || !organizationId ? state.rows : undefined;
}
