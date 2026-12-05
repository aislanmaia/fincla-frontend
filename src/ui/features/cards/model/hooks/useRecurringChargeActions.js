import { useCallback } from "react";
import { ackRecurringChargeAlert, unackRecurringChargeAlert, updateRecurringCharge } from "../../../../../api/recurringCharges";
import { afterWrite, SAVE_FAILED_NOTICE, useAction } from "./useUndoNotice.js";

/**
 * Ações de assinatura (S §6): "Não é assinatura" (`dismissed`), "Uso pouco"/"Continuo usando" (`is_low_usage`) e "Entendi" (ack).
 * Desfazer = o PATCH contrário ou `DELETE ack`. Falha: aviso TO "Não foi possível salvar" (sem Desfazer), a linha segue como estava
 * (nada é reposto antes da resposta) e nada é recarregado. Sucesso: memória esquecida e só os blocos de `reload` recarregados.
 */
export function useRecurringChargeActions({ organizationId, card, notices, reload = [] }) {
  const action = useAction();
  const failed = useCallback((id) => notices.notify({ id: `${id}:failed`, text: SAVE_FAILED_NOTICE, undo: null }), [notices]);
  const patch = useCallback((key, body) => updateRecurringCharge(card.id, key, body, organizationId), [card?.id, organizationId]);

  const dismiss = useCallback(async (item) => {
    notices.leave("mutation-started");
    const result = await action.run(() => patch(item.key, { dismissed: true }), () => SAVE_FAILED_NOTICE);
    if (!result.ok) { if (!result.skipped) failed(`dismiss:${item.key}`); return result; }
    afterWrite(organizationId, reload);
    notices.notify({
      id: `dismiss:${item.key}`,
      text: `${item.name} saiu das assinaturas`,
      undo: { run: async () => { await patch(item.key, { dismissed: false }); afterWrite(organizationId, reload); } },
    });
    return result;
  }, [action.run, patch, notices, organizationId, reload, failed]);

  const setLowUsage = useCallback(async (item, value) => {
    notices.leave("mutation-started");
    const result = await action.run(() => patch(item.key, { is_low_usage: Boolean(value) }), () => SAVE_FAILED_NOTICE);
    if (!result.ok) { if (!result.skipped) failed(`low-usage:${item.key}`); return result; }
    afterWrite(organizationId, reload);
    return result;
  }, [action.run, patch, notices, organizationId, reload, failed]);

  const ack = useCallback(async (alert) => {
    notices.leave("mutation-started");
    const result = await action.run(() => ackRecurringChargeAlert(card.id, alert.id, organizationId), () => SAVE_FAILED_NOTICE);
    if (!result.ok) { if (!result.skipped) failed(`ack:${alert.id}`); return result; }
    afterWrite(organizationId, reload);
    notices.notify({
      id: `ack:${alert.id}`,
      text: "Aviso dispensado",
      undo: { run: async () => { await unackRecurringChargeAlert(card.id, alert.id, organizationId); afterWrite(organizationId, reload); } },
    });
    return result;
  }, [action.run, card?.id, organizationId, notices, reload, failed]);

  return { dismiss, setLowUsage, continueUsing: (item) => setLowUsage(item, false), ack, pending: action.pending, error: action.error };
}
