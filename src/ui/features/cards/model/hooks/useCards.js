import { useMemo } from "react";
import { listCreditCards } from "../../../../../api/creditCards";
import { walletSummary } from "../wallet.js";
import { requestKey, useKeyedResource } from "./requestKey.js";

/**
 * Cartões da organização: ativos e arquivados (D1, D2). Falha da lista é `error` (nunca "0 cartões").
 * `includeArchived` já faz parte da chave e da forma da chamada, mas o pedido ainda é o mesmo: o backend só passa a trazer
 * arquivados com o BE-12 (api#590); até lá `archived` sai vazio.
 */
export function useCards({ organizationId, includeArchived = false, enabled = true }) {
  const resource = useKeyedResource({
    key: organizationId && enabled ? requestKey("cards", organizationId, includeArchived) : null,
    load: () => listCreditCards(organizationId),
  });
  const summary = useMemo(() => (resource.data ? walletSummary(resource.data) : null), [resource.data]);
  return { ...resource, cards: resource.data, summary, active: summary?.active ?? [], archived: includeArchived ? summary?.archived ?? [] : [] };
}
