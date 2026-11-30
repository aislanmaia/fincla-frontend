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
 * Leitura de saldo numa DATA (`atDate`), com os estados que a tela precisa: `loading` (a data pedida
 * ainda não respondeu: nada de mostrar o número de outra data/org), `ready` (com `value`; `stale` =
 * recarregando depois de salvar, com o último valor da MESMA org e data, que a tela mostra
 * esmaecido) e `unknown` (erro, ou `read` devolveu `null`: nunca vira zero).
 * `read(organizationId, atDate)` devolve uma Promise do valor, ou `null` quando ele é inválido.
 * Compartilhado pelo saldo de abertura e pelo saldo do último dia do período encerrado (#381).
 */
export function useBalanceAtDate({ organizationId, enabled, atDate, refreshKey = 0, read }) {
  const [result, setResult] = useState({ base: null, refresh: null, value: null, failed: false });
  const base = organizationId && atDate ? `${organizationId}|${atDate}` : null;

  useEffect(() => {
    if (!enabled || !base) return undefined;
    let cancelled = false;
    read(organizationId, atDate)
      .then((value) => {
        if (cancelled) return;
        setResult({ base, refresh: refreshKey, value, failed: value === null });
      })
      .catch(() => {
        if (!cancelled) setResult({ base, refresh: refreshKey, value: null, failed: true });
      });
    return () => { cancelled = true; };
    // `read` é uma função do módulo (estável); a data e a organização é que mudam a leitura.
  }, [enabled, base, refreshKey, organizationId, atDate]);

  if (!enabled || !base) return { status: "unknown", value: null, atDate, stale: false };
  if (result.base !== base) return { status: "loading", value: null, atDate, stale: false };
  if (result.failed) return { status: "unknown", value: null, atDate, stale: false };
  return { status: "ready", value: result.value, atDate, stale: result.refresh !== refreshKey };
}

const readTotalAvailable = (organizationId, atDate) =>
  getBalanceSummary(organizationId, atDate).then((summary) =>
    typeof summary?.total_available === "number" && Number.isFinite(summary.total_available) ? summary.total_available : null,
  );

/**
 * Saldo REAL no dia anterior ao início do período (`GET /balances/summary?at_date=`), o mesmo
 * critério do Saldo total (contas que entram no total, sem cartões). Estados em `useBalanceAtDate`
 * (aqui o valor se chama `amount`).
 */
export function useOpeningBalance({ organizationId, enabled, periodStart, refreshKey = 0 }) {
  const atDate = dayBefore(periodStart);
  const { value, ...rest } = useBalanceAtDate({ organizationId, enabled, atDate, refreshKey, read: readTotalAvailable });
  return { ...rest, amount: value };
}
