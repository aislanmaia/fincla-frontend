import { useCallback } from "react";
import { getRevolvingPayoff } from "../../../../../api/debts";
import { usePreviewRequest } from "./usePreviewRequest.js";

/**
 * E31 plano do cheque especial: pagando `monthlyPayment` (texto decimal do fio) por mês. `null` = `idle` (nada é pedido).
 * Debounce de 400 ms (o valor muda por tecla); outro valor, dívida ou organização cancela o pedido anterior (R-G15).
 * Devolve `{ status, data, error, slow, previous, retry }`, como as demais prévias.
 */
export function useRevolvingPayoff({ organizationId, debtId, monthlyPayment, enabled = true } = {}) {
  const request = useCallback((b, signal) => getRevolvingPayoff(organizationId, debtId, b.monthly_payment, { signal }), [organizationId, debtId]);
  return usePreviewRequest({ kind: "revolving-payoff", organizationId, debtId, body: monthlyPayment ? { monthly_payment: monthlyPayment } : null, request, delay: 400, enabled });
}
