import { useKeyedResource } from "../../../cards/model/hooks/requestKey.js";
import { getDebtSchedule } from "../../../../../api/debts";
import { debtRequestKey } from "../debtFormat.js";

/** E6: o cronograma (parcelas pagas antes agrupadas + linhas). Chave = organização + dívida (R-G15). */
export function useDebtSchedule({ organizationId, debtId, enabled = true } = {}) {
  return useKeyedResource({
    key: debtId ? debtRequestKey("schedule", organizationId, debtId) : null,
    load: () => getDebtSchedule(organizationId, debtId),
    enabled,
  });
}
