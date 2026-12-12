import { useKeyedResource } from "../../../cards/model/hooks/requestKey.js";
import { getDebtPaidSplit } from "../../../../../api/debts";
import { debtRequestKey } from "../debtFormat.js";
import { useRefetchOnDebtChange } from "./debtInvalidation.js";

/**
 * E30: do que foi pago em dívidas no período, quanto foi juros e quanto abateu a dívida (só leitura).
 * A chave carrega organização e período; sem organização ou sem período, `idle` e nada é pedido.
 */
export function useDebtPaidSplit({ organizationId, start, end, enabled = true } = {}) {
  const ready = Boolean(start && end);
  const resource = useKeyedResource({
    key: ready ? debtRequestKey("paid-split", organizationId, start, end) : null,
    load: () => getDebtPaidSplit(organizationId, { start, end }),
    enabled: enabled && ready,
  });
  useRefetchOnDebtChange({ organizationId, reload: resource.reload, enabled: enabled && ready });
  return resource;
}
