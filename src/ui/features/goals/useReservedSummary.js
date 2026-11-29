import { useEffect, useState } from "react";
import { getReservedSummary } from "../../../api/goals";
import { listAccounts } from "../../../api/accounts";

/**
 * `GET /goals/reserved` + quais contas entram no total. Qualquer leitura falhou?
 * `null` — quem lê cai no comportamento de antes, sem inventar reserva zero.
 * `refreshKey` sobe com cada transação salva no app, como o resto da Visão Geral.
 */
export function useReservedSummary(args) {
  return useReservedSummaryState(args).data;
}

/**
 * Igual a `useReservedSummary`, e diz se a PRIMEIRA leitura terminou (com sucesso ou não): quem desenha o saldo
 * espera por ela para a divisão "disponível × reservado" não entrar depois e empurrar o card.
 */
export function useReservedSummaryState({ organizationId, enabled = true, refreshKey = 0 }) {
  // Um estado só: o dado, de que organização veio e com que versão (`refreshKey`) foi LIDO.
  const [read, setRead] = useState({ data: null, loaded: false, orgId: null, token: null });
  useEffect(() => {
    if (!enabled || !organizationId) {
      setRead({ data: null, loaded: false, orgId: null, token: null });
      return undefined;
    }
    let cancelled = false;
    const token = refreshKey;
    Promise.all([getReservedSummary(organizationId), listAccounts(organizationId, true)])
      .then(([summary, accounts]) => {
        if (cancelled) return;
        const included = new Set((accounts || []).filter((a) => a.include_in_total !== false).map((a) => a.id));
        setRead({ data: { summary, includedAccountIds: included }, loaded: true, orgId: organizationId, token });
      })
      .catch(() => { if (!cancelled) setRead({ data: null, loaded: true, orgId: organizationId, token }); });
    return () => { cancelled = true; };
  }, [organizationId, enabled, refreshKey]);
  // No quadro da troca de organização o estado ainda é o da anterior: nada dele passa adiante.
  if (read.orgId !== organizationId) return { data: null, loaded: false, orgId: null, token: null };
  return read;
}
