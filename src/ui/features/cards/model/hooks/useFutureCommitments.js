import { useMemo } from "react";
import { getFutureCommitments } from "../../../../../api/creditCards";
import { forecastEntry } from "../commitments.js";
import { requestKey, useKeyedResource } from "./requestKey.js";

/**
 * Compromissos futuros do cartão: `by_invoice` (fonte única por fatura), `remaining_balance`, `ending_soon`. `months` ≤ 24.
 * `byInvoice: null` = a resposta não trouxe `by_invoice` (desconhecido, nunca "nenhuma fatura prevista"); `[]` = trouxe e é vazio.
 * `forecast` = a "já prevista" (N57a) ou `null` (sem entrada depois da aberta: o bloco some).
 */
export function useFutureCommitments({ organizationId, card, months = 24, includeInventory = true, includeRemaining = true, enabled = true }) {
  const cardId = card?.id ?? null;
  const safeMonths = Math.min(Math.max(1, months), 24);
  const resource = useKeyedResource({
    key: organizationId && cardId != null && enabled ? requestKey("future", organizationId, cardId, safeMonths, includeInventory, includeRemaining) : null,
    load: () => getFutureCommitments(cardId, organizationId, safeMonths, includeInventory, includeRemaining),
  });
  const view = useMemo(() => {
    if (resource.status !== "ready") return null;
    const raw = resource.data;
    const byInvoice = Array.isArray(raw?.by_invoice) ? raw.by_invoice : null;
    return {
      raw,
      byInvoice,
      remainingBalance: raw?.remaining_balance ?? null,
      endingSoon: raw?.ending_soon ?? [],
      forecast: byInvoice ? forecastEntry(byInvoice) : null,
    };
  }, [resource.status, resource.data]);
  return { ...resource, ...(view ?? { raw: null, byInvoice: null, remainingBalance: null, endingSoon: [], forecast: null }) };
}
