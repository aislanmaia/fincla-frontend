import { useMemo } from "react";
import { listCreditCards } from "../../../../../api/creditCards";
import { walletSummary } from "../wallet.js";
import { requestKey, useKeyedResource } from "./requestKey.js";

/**
 * Cartões da organização: ativos e arquivados (D1, D2). Falha da lista é `error` (nunca "0 cartões").
 * `includeArchived` (BE-12) faz parte da chave e vai ao servidor como `include_archived=true`; sem ele o servidor traz só os ativos.
 */
export function useCards({ organizationId, includeArchived = false, enabled = true }) {
  const resource = useKeyedResource({
    key: organizationId && enabled ? requestKey("cards", organizationId, includeArchived) : null,
    load: () => listCreditCards(organizationId, { includeArchived }),
  });
  const summary = useMemo(() => (resource.data ? walletSummary(resource.data) : null), [resource.data]);
  return { ...resource, cards: resource.data, summary, active: summary?.active ?? [], archived: includeArchived ? summary?.archived ?? [] : [] };
}
