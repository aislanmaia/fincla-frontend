import { useCallback } from "react";
import { simulatePayoff } from "../../../../../api/debts";
import { usePreviewRequest } from "./usePreviewRequest.js";

/** Debounce do Simular: 400 ms depois da última tecla (SPEC-telas B3). */
export const SCENARIO_DEBOUNCE_MS = 400;
/** Acima disso, "calculando" ganha "Contas longas levam alguns segundos." (B3 §5). */
export const SCENARIO_SLOW_MS = 3000;

/**
 * E26 Simular (Hoje × Com o extra). `body` = `{ extra_payments, settle_on, penalty }` ou `null` enquanto não há valor
 * (então `idle`). Debounce de 400 ms + `AbortController` no pedido anterior; resposta velha descartada; `slow` acima de 3 s;
 * 503 `DEBT_SIMULATION_TIMEOUT` chega como `error.code`.
 */
export function usePayoffScenario({ organizationId, debtId, body, enabled = true } = {}) {
  const request = useCallback((b, signal) => simulatePayoff(organizationId, debtId, b, { signal }), [organizationId, debtId]);
  return usePreviewRequest({ kind: "scenario", organizationId, debtId, body, request, delay: SCENARIO_DEBOUNCE_MS, slowAfter: SCENARIO_SLOW_MS, enabled });
}
