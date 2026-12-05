import { useMemo } from "react";
import { getRecurringCharges } from "../../../../../api/recurringCharges";
import { requestKey, useKeyedResource } from "./requestKey.js";

/**
 * Assinaturas do cartão (itens, totais e avisos). Falha é `error` (a tela diz "Não foi possível carregar os avisos/assinaturas";
 * nunca "nenhum aviso"). `isEmpty` = respondeu sem itens e sem avisos.
 */
export function useRecurringCharges({ organizationId, card, locale = "pt-BR", enabled = true }) {
  const cardId = card?.id ?? null;
  const resource = useKeyedResource({
    key: organizationId && cardId != null && enabled ? requestKey("recurring", organizationId, cardId, locale) : null,
    load: () => getRecurringCharges(cardId, organizationId, locale),
  });
  const view = useMemo(() => {
    if (resource.status !== "ready") return null;
    const d = resource.data;
    const items = d?.items ?? [];
    // The API sends `item: null` on every alert but "stopped" (the item left `items`): the item is `items[item_key]`.
    const byKey = new Map(items.map((i) => [i.key, i]));
    const alerts = (d?.alerts ?? []).map((a) => (a.item ? a : { ...a, item: byKey.get(a.item_key) ?? null }));
    return { items, alerts, totals: d ? { monthly: d.monthly_total, yearly: d.yearly_total, lowUsageYearly: d.low_usage_yearly } : null, otherAccountsCount: d?.other_accounts_count ?? 0, isEmpty: items.length === 0 && alerts.length === 0 };
  }, [resource.status, resource.data]);
  return { ...resource, ...(view ?? { items: [], alerts: [], totals: null, otherAccountsCount: 0, isEmpty: false }) };
}
