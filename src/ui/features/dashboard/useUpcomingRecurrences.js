import { useCallback, useEffect, useState } from "react";
import { getRecurringProjection } from "../../../api/recurringSeries";
import { buildUpcomingRows, upcomingWindow } from "./upcomingWindow.js";

/**
 * Despesas recorrentes dos próximos 14 dias, direto da projeção (todas as ocorrências da
 * janela, não só a próxima de cada série). Independe do período escolhido na Visão Geral.
 *
 * `status`: "loading" | "ready" (`rows` pode ser vazio) | "error" (a primeira carga falhou;
 * uma recarga que falha mantém o que já se sabe). `retry()` tenta de novo.
 * `hasContent`: o card tem o que mostrar (itens ou erro) — é o que a página usa para
 * reservar, ou não, a coluna dele na grade.
 */
export function useUpcomingRecurrences({ organizationId, refreshKey = 0 }) {
  // `org` junto: linhas de outra organização nunca aparecem enquanto as novas não chegam.
  const [state, setState] = useState({ org: null, status: "loading", rows: [] });
  const [tick, setTick] = useState(0);
  const today = upcomingWindow().today;
  useEffect(() => {
    if (!organizationId) {
      setState({ org: null, status: "ready", rows: [] });
      return undefined;
    }
    let cancelled = false;
    const window = upcomingWindow();
    // Janela da API: desde hoje (ela só devolve o que é depois de hoje); o corte em amanhã é nosso.
    getRecurringProjection(organizationId, window.today, window.end)
      .then((res) => {
        if (!cancelled) setState({ org: organizationId, status: "ready", rows: buildUpcomingRows(res.items, window) });
      })
      .catch(() => {
        if (cancelled) return;
        setState((prev) => (prev.org === organizationId && prev.status === "ready" ? prev : { org: organizationId, status: "error", rows: [] }));
      });
    return () => { cancelled = true; };
  }, [organizationId, refreshKey, today, tick]);
  const retry = useCallback(() => {
    setState((prev) => ({ ...prev, status: "loading" }));
    setTick((n) => n + 1);
  }, []);
  const current = state.org === organizationId || !organizationId ? state : { org: organizationId, status: "loading", rows: [] };
  return {
    status: current.status,
    rows: current.rows,
    retry,
    hasContent: current.status === "error" || (current.status === "ready" && current.rows.length > 0),
  };
}
