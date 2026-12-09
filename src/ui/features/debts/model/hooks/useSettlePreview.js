import { useCallback } from "react";
import { previewSettlement } from "../../../../../api/debts";
import { usePreviewRequest } from "./usePreviewRequest.js";

/**
 * E27 prévia da quitação ("Confirmar quitação"; mesmo corpo do E22, nada grava). Pede na hora (sem debounce: o corpo muda por
 * escolha, não por tecla); corpo novo cancela o anterior e a resposta dele nunca chega à tela.
 */
export function useSettlePreview({ organizationId, debtId, body, enabled = true } = {}) {
  const request = useCallback((b, signal) => previewSettlement(organizationId, debtId, b, { signal }), [organizationId, debtId]);
  return usePreviewRequest({ kind: "settle-preview", organizationId, debtId, body, request, delay: 0, enabled });
}
