import { useCallback } from "react";
import { getPayoffEstimate } from "../../../../../api/debts";
import { usePreviewRequest } from "./usePreviewRequest.js";

/**
 * E25 estimativa de quitação numa data (tela Quitar: `amount`, `amount_if_open_paid`, `open_installments[]`,
 * `lender_quote`). `on` = `YYYY-MM-DD` ou `null` (então `idle`). Pede na hora (a data muda por escolha, não por tecla);
 * outra data, dívida ou organização cancela o pedido anterior e a resposta dele nunca chega à tela (R-G15).
 * Devolve `{ status, data, error, slow, previous, retry }`, como as prévias.
 */
export function usePayoffEstimate({ organizationId, debtId, on, enabled = true } = {}) {
  const request = useCallback((b, signal) => getPayoffEstimate(organizationId, debtId, b.on, { signal }), [organizationId, debtId]);
  return usePreviewRequest({ kind: "payoff-estimate", organizationId, debtId, body: on ? { on } : null, request, delay: 0, enabled });
}
