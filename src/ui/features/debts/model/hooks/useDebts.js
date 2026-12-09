import { useKeyedResource } from "../../../cards/model/hooks/requestKey.js";
import { listDebts } from "../../../../../api/debts";
import { debtRequestKey } from "../debtFormat.js";
import { useRefetchOnDebtChange } from "./debtInvalidation.js";

/**
 * E1: a lista de dívidas da organização (`active` por tipo, padrão; `closed` = quitadas + arquivadas).
 * R-G15: a chave carrega a organização; sem organização, `idle` e nada é pedido; resposta atrasada de outra organização é descartada.
 */
export function useDebts({ organizationId, status = "active", sort = "family", enabled = true } = {}) {
  const resource = useKeyedResource({
    key: debtRequestKey("list", organizationId, status, sort),
    load: () => listDebts(organizationId, { status, sort }),
    enabled,
  });
  useRefetchOnDebtChange({ organizationId, reload: resource.reload, enabled });
  return resource;
}
