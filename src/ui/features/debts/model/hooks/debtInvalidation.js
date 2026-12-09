import { useEffect, useRef } from "react";
import { forgetOrganization } from "../../../cards/model/hooks/requestKey.js";

/**
 * Atualização entre instâncias das leituras de Dívidas. Uma escrita que não navega (ou um Desfazer feito no aviso, que
 * vive fora da tela) chama `notifyDebtChanged(organizationId, debtId?)`; todo hook de leitura montado da MESMA organização
 * (e, nos hooks de uma dívida, da mesma dívida; sem `debtId` vale para todas) refaz o pedido no lugar (`reload`, sem
 * esqueleto). Outra organização nunca é tocada (R-G15). Sem estado além dos assinantes montados.
 */
const listeners = new Set();

/** Avisa que dados de Dívidas da organização mudaram (da dívida `debtId`, se informada). */
export function notifyDebtChanged(organizationId, debtId = null) {
  if (!organizationId) return;
  // Antes dos assinantes: uma tela montada depois nunca revê a memória de antes da mudança (os montados recarregam no lugar).
  forgetOrganization(organizationId);
  for (const listener of [...listeners]) listener(organizationId, debtId);
}

/**
 * Faz `resource.reload()` quando `notifyDebtChanged` dispara para esta organização. `debtId` informado = hook de uma
 * dívida: só reage à dela (ou à notificação sem dívida); sem `debtId` = hook de lista/organização: reage a qualquer uma.
 */
export function useRefetchOnDebtChange({ organizationId, debtId = null, reload, enabled = true }) {
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  useEffect(() => {
    if (!enabled || !organizationId) return undefined;
    const listener = (org, changed) => {
      if (org !== organizationId) return;
      if (debtId && changed && changed !== debtId) return;
      reloadRef.current?.();
    };
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, [organizationId, debtId, enabled]);
}
