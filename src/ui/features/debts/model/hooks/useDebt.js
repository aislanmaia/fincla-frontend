import { useKeyedResource } from "../../../cards/model/hooks/requestKey.js";
import { getDebt } from "../../../../../api/debts";
import { debtRequestKey } from "../debtFormat.js";

/** E3: o detalhe de uma dívida. Chave = organização + dívida (R-G15); 404 chega como `error.notFound`. */
export function useDebt({ organizationId, debtId, enabled = true } = {}) {
  return useKeyedResource({
    key: debtId ? debtRequestKey("debt", organizationId, debtId) : null,
    load: () => getDebt(organizationId, debtId),
    enabled,
  });
}
