import { useMemo } from "react";
import { listAccounts } from "../../../../../api/accounts";
import { requestKey, useKeyedResource } from "./requestKey.js";

/**
 * Contas para "Pago com a conta" (D104, N37): só da moeda do cartão E abertas até a data do pagamento (o backend recusa conta
 * aberta depois com 422 INVOICE_PAYMENT_ACCOUNT_INVALID). Conta inativa não entra. Se a lista falha, o seletor cai só na conta
 * do cartão (`fallback: true`, sem mensagem; §5). Se a lista veio mas nenhuma conta serve, também só a do cartão (`fallback: true`): nunca oferece outra conta nem outra moeda.
 */
export function useAccountsForPayment({ organizationId, card, paidDate, enabled = true }) {
  const resource = useKeyedResource({
    key: organizationId && card?.id != null && enabled ? requestKey("accounts", organizationId) : null,
    load: () => listAccounts(organizationId),
  });
  const view = useMemo(() => {
    const currency = card?.currency ?? null;
    if (resource.status === "ready") {
      const options = (resource.data ?? []).filter((a) => a.is_active !== false && currency != null && a.currency === currency && (!paidDate || !a.initial_date || a.initial_date <= paidDate));
      // Nenhuma conta serve: só a do cartão (D104), nunca lista vazia.
      if (options.length === 0 && card?.account_id) return { options: [{ id: card.account_id, name: null, currency }], fallback: true };
      return { options, fallback: false };
    }
    if (resource.status === "error") return { options: card?.account_id ? [{ id: card.account_id, name: null, currency }] : [], fallback: true };
    return { options: [], fallback: false };
  }, [resource.status, resource.data, card?.currency, card?.account_id, paidDate]);
  return { ...resource, ...view };
}
