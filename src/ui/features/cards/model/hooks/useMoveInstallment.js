import { useCallback } from "react";
import { moveInstallmentToInvoice } from "../../../../../api/creditCards";
import { moveNoticeText } from "../undo.js";
import { afterWrite, useAction } from "./useUndoNotice.js";

export const MOVE_FAILED = "Não foi possível mover a parcela.";

/**
 * Mover parcela (JN.19): `scope` "single" (só esta) ou "following" (esta e as próximas, BE-6). Destino = origem não faz pedido.
 * Sucesso: aviso "Parcela {n} do {compra} movida para {mês}" (ou "{n} parcelas movidas…") com Desfazer = `move-invoice` de volta
 * para a fatura de origem, com o MESMO `scope`; memória esquecida e só os blocos de `reload` recarregados.
 * Erro: "Não foi possível mover a parcela." e a tela não muda.
 */
export function useMoveInstallment({ organizationId, card, notices, reload = [] }) {
  const action = useAction();

  const move = useCallback(async ({ transactionId, n, purchase, origin, target, scope = "single", count = 1 }) => {
    if (origin.year === target.year && origin.month === target.month) return { ok: false, skipped: true };
    notices.leave("mutation-started");
    const body = (to) => ({ target_year: to.year, target_month: to.month, scope });
    const result = await action.run(() => moveInstallmentToInvoice(card.id, transactionId, organizationId, body(target)), () => MOVE_FAILED);
    if (!result.ok) return result;
    afterWrite(organizationId, reload);
    notices.notify({
      id: `move:${card.id}:${transactionId}:${target.year}-${target.month}`,
      text: moveNoticeText({ count, n, purchase, month: target.month }),
      undo: { run: async () => { await moveInstallmentToInvoice(card.id, transactionId, organizationId, body(origin)); afterWrite(organizationId, reload); } },
    });
    return result;
  }, [action.run, card?.id, organizationId, notices, reload]);

  return { move, pending: action.pending, error: action.error };
}
