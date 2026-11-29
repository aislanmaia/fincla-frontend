import { useEffect, useState } from "react";
import { getBalanceSummary } from "../../../api/balances";
import { parseLocalYmd, toIsoLocalDate } from "./dashboardDateRange.js";

/** O dia anterior ao início do período, em data local ("YYYY-MM-DD"). */
export function dayBefore(ymd) {
  const d = parseLocalYmd(ymd);
  if (!d) return null;
  d.setDate(d.getDate() - 1);
  return toIsoLocalDate(d);
}

/**
 * Saldo REAL no dia anterior ao início do período (`GET /balances/summary?at_date=`), o mesmo
 * critério do Saldo total (contas que entram no total, sem cartões). Estados:
 * `loading` (a data pedida ainda não respondeu: nada de mostrar o número de outra data/org),
 * `ready` (com `amount`; `stale` = recarregando depois de salvar, com o último valor da MESMA
 * org e data, que a tela mostra esmaecido) e `unknown` (erro, ou valor ausente: nunca vira zero).
 */
export function useOpeningBalance({ organizationId, enabled, periodStart, refreshKey = 0 }) {
  const atDate = dayBefore(periodStart);
  const [result, setResult] = useState({ base: null, refresh: null, amount: null, failed: false });
  const base = organizationId && atDate ? `${organizationId}|${atDate}` : null;

  useEffect(() => {
    if (!enabled || !base) return undefined;
    let cancelled = false;
    getBalanceSummary(organizationId, atDate)
      .then((summary) => {
        if (cancelled) return;
        const amount = typeof summary?.total_available === "number" && Number.isFinite(summary.total_available) ? summary.total_available : null;
        setResult({ base, refresh: refreshKey, amount, failed: amount === null });
      })
      .catch(() => {
        if (!cancelled) setResult({ base, refresh: refreshKey, amount: null, failed: true });
      });
    return () => { cancelled = true; };
  }, [enabled, base, refreshKey, organizationId, atDate]);

  if (!enabled || !base) return { status: "unknown", amount: null, atDate, stale: false };
  if (result.base !== base) return { status: "loading", amount: null, atDate, stale: false };
  if (result.failed) return { status: "unknown", amount: null, atDate, stale: false };
  return { status: "ready", amount: result.amount, atDate, stale: result.refresh !== refreshKey };
}
