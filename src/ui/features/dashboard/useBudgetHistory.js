import { useCallback, useEffect, useState } from "react";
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
 * O orçamento já existia naquele mês? `GET /budgets?today=<mês>` devolve o orçamento de HOJE em qualquer mês
 * (com o gasto da categoria nele): sem este filtro, um orçamento criado hoje já mostraria barras de meses antigos.
 * Existia se foi criado até o último dia do mês (`monthStart` = "2026-08-01"). Sem data de criação, não se sabe:
 * vale a leitura (nunca some uma barra por falta de um campo).
 */
export function existedInMonth(createdAt, monthStart) {
  const created = /^(\d{4}-\d{2}-\d{2})/.exec(String(createdAt ?? ""))?.[1];
  const match = /^(\d{4})-(\d{2})/.exec(String(monthStart ?? ""));
  if (!created || !match) return true;
  const lastDay = new Date(Number(match[1]), Number(match[2]), 0).getDate();
  return created <= `${match[1]}-${match[2]}-${String(lastDay).padStart(2, "0")}`;
}

/**
 * "Seus últimos meses em X" (detalhe B): o gasto de cada um dos 3 meses anteriores pela REGRA DO ORÇAMENTO
 * (a mesma do "Gasto" do aviso), lido de `GET /v1/budgets?today=<mês>`. `cache` (um `Map` que mora enquanto a gaveta
 * está aberta) guarda a resposta de cada org + mês: voltar à lista e abrir outro aviso não repete a leitura.
 * Mês em que o orçamento não existia não vira barra (nada de zero inventado). Se QUALQUER mês falhar: `failed`
 * (a tela mostra o erro) e `retry` lê de novo só os que faltam. `rows` = `[{ month: "2026-08", spent }]`.
 */
export function useBudgetHistory({ organizationId, tagId, asOfDate, enabled, cache }) {
  const [state, setState] = useState({ rows: [], loaded: false, failed: false });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  useEffect(() => {
    const months = previousMonthStarts(asOfDate);
    if (!enabled || !organizationId || !tagId || months.length === 0) {
      setState({ rows: [], loaded: false, failed: false });
      return undefined;
    }
    let cancelled = false;
    setState({ rows: [], loaded: false, failed: false });
    Promise.all(
      months.map(async (start) => {
        const key = `${organizationId}|${start}`;
        let list = cache?.get(key);
        if (!list) {
          try {
            list = (await listBudgets(organizationId, "monthly", true, start)).budgets ?? [];
          } catch {
            return { start, failed: true };
          }
          cache?.set(key, list);
        }
        const row = list.find((b) => String(b.tag_id) === String(tagId) && b.period_type === "monthly");
        const spent = row && existedInMonth(row.created_at, start) ? Number(row.spent_amount) : NaN;
        return { start, row: Number.isFinite(spent) ? { month: start.slice(0, 7), spent } : null };
      }),
    ).then((results) => {
      if (cancelled) return;
      setState({ rows: results.map((r) => r.row).filter(Boolean), loaded: true, failed: results.some((r) => r.failed) });
    });
    return () => { cancelled = true; };
  }, [organizationId, tagId, asOfDate, enabled, cache, attempt]);
  return { ...state, retry };
}

/**
 * "Tem orçamento": o MESMO critério da tela de Orçamentos (qualquer orçamento da categoria, inclusive inativo),
 * lido pela mesma chamada (`GET /v1/budgets` sem filtros). `tagIds` = `Set` de ids de tag; `failed` = não deu para saber.
 */
export function useBudgetedTagIds({ organizationId, enabled }) {
  const [state, setState] = useState({ tagIds: new Set(), loaded: false, failed: false });
  useEffect(() => {
    if (!enabled || !organizationId) {
      setState({ tagIds: new Set(), loaded: false, failed: false });
      return undefined;
    }
    let cancelled = false;
    listBudgets(organizationId)
      .then((res) => { if (!cancelled) setState({ tagIds: new Set((res.budgets ?? []).map((b) => String(b.tag_id))), loaded: true, failed: false }); })
      .catch(() => { if (!cancelled) setState({ tagIds: new Set(), loaded: true, failed: true }); });
    return () => { cancelled = true; };
  }, [organizationId, enabled]);
  return state;
}
