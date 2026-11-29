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
 * `loading` (a data pedida ainda não respondeu: nada de mostrar o número do período anterior),
 * `ready` (com `amount`) e `unknown` (erro, ou valor ausente: nunca vira zero).
 */
export function useOpeningBalance({ organizationId, enabled, periodStart, refreshKey = 0 }) {
  const atDate = dayBefore(periodStart);
  const [result, setResult] = useState({ key: null, amount: null, failed: false });
  const key = organizationId && atDate ? `${organizationId}|${atDate}|${refreshKey}` : null;

  useEffect(() => {
    if (!enabled || !key) return undefined;
    let cancelled = false;
    getBalanceSummary(organizationId, atDate)
      .then((summary) => {
        if (cancelled) return;
        const amount = typeof summary?.total_available === "number" && Number.isFinite(summary.total_available) ? summary.total_available : null;
        setResult({ key, amount, failed: amount === null });
      })
      .catch(() => {
        if (!cancelled) setResult({ key, amount: null, failed: true });
      });
    return () => { cancelled = true; };
  }, [enabled, key, organizationId, atDate]);

  if (!enabled || !key) return { status: "unknown", amount: null, atDate };
  if (result.key !== key) return { status: "loading", amount: null, atDate };
  return result.failed ? { status: "unknown", amount: null, atDate } : { status: "ready", amount: result.amount, atDate };
}
