import { listTransactions, getTransactionsSummary } from "../../../../../api/transactions";
import { requestKey, useKeyedResource } from "./requestKey.js";

/**
 * Lançamentos do cartão (lista) e o resumo do mesmo recorte (`/transactions/summary`): dois pedidos, dois estados, dois "Tentar
 * de novo" (§5: o resumo pode falhar e a lista continuar). `invoiceId` = recorte por fatura (D52; sem ele, todas).
 * `purchasesOnly` = uma linha por COMPRA (a parcelada só como 1ª parcela) pela data da compra, não uma por parcela pelo vencimento.
 */
export function useCardTransactions({ organizationId, card, invoiceId = null, limit = 20, page = 1, search = "", includeSummary = true, enabled = true, purchasesOnly = false }) {
  const cardId = card?.id ?? null;
  const on = Boolean(organizationId) && cardId != null && enabled;
  const scope = { organization_id: organizationId, credit_card_id: cardId, ...(invoiceId != null ? { invoice_id: invoiceId } : {}), ...(search ? { description: search } : {}) };
  const list = useKeyedResource({
    key: on ? requestKey("transactions", organizationId, cardId, invoiceId, limit, page, search, purchasesOnly) : null,
    load: () => listTransactions({ ...scope, limit, page, sort_by: "date", sort_order: "desc", ...(purchasesOnly ? { purchases_only: true } : {}) }),
  });
  const summary = useKeyedResource({
    key: on && includeSummary ? requestKey("transactions-summary", organizationId, cardId, invoiceId, search) : null,
    load: () => getTransactionsSummary({ ...scope, include_breakdown: true }),
  });
  return {
    list: { ...list, rows: list.data?.data ?? [], pagination: list.data?.pagination ?? null, isEmpty: list.status === "ready" && (list.data?.data ?? []).length === 0 },
    summary: { ...summary, breakdown: summary.data?.breakdown ?? null },
  };
}
