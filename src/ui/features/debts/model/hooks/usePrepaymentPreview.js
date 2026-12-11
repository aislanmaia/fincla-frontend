import { useCallback } from "react";
import { previewPrepayment } from "../../../../../api/debts";
import { usePreviewRequest } from "./usePreviewRequest.js";

/** Debounce da prévia das opções do banco no valor/data/conta (A64). */
export const PREPAYMENT_PREVIEW_DEBOUNCE_MS = 400;

/**
 * E29 prévia das duas opções do banco (diminuir prazo × diminuir parcela). `body` = `{ installment_seq?, amount, occurred_on,
 * source }` ou `null`. Debounce de 400 ms, pedido anterior cancelado, resposta da organização/corpo anterior descartada.
 */
export function usePrepaymentPreview({ organizationId, debtId, body, enabled = true } = {}) {
  const request = useCallback((b, signal) => previewPrepayment(organizationId, debtId, b, { signal }), [organizationId, debtId]);
  return usePreviewRequest({ kind: "prepayment-preview", organizationId, debtId, body, request, delay: PREPAYMENT_PREVIEW_DEBOUNCE_MS, enabled });
}
