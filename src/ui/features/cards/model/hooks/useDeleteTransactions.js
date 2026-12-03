import { useCallback } from "react";
import { deleteTransactions as deleteTransactionsApi, restoreTrash } from "../../../../../api/transactions";
import { afterWrite, useAction } from "./useUndoNotice.js";

export const DELETE_FAILED = "Não foi possível excluir o lançamento.";
export const RESTORE_FAILED = "Não foi possível restaurar o lançamento.";

/** `detail.message` do servidor (o passo que recusou: aporte de meta, conta encerrada…), ou `null`. */
const serverMessage = (error) => {
  const message = error?.response?.data?.detail?.message;
  return error?.response?.status === 422 && typeof message === "string" && message.trim() ? message : null;
};

/**
 * Excluir lançamentos para a lixeira (BE-13) e restaurar. `deleteTransactions({ ids }) → { trashIds }`: um `DELETE` por compra (parcela leva a
 * compra inteira; ids já levados não repetem o pedido). Sucesso: memória esquecida e só os blocos de `reload` recarregados. Quem chama monta
 * o aviso com Desfazer = `restore({ trashIds })`, que restaura na ORDEM INVERSA e recarrega. Erro: 422 mostra a mensagem do servidor; o resto,
 * "Não foi possível excluir o lançamento."; o erro sobe (com `trashIds` das que já foram, num lote) e a tela não muda. Em falha no meio do lote
 * recarrega mesmo assim (algo mudou).
 */
export function useDeleteTransactions({ organizationId, notices, reload = [] }) {
  const action = useAction();

  const deleteTransactions = useCallback(async ({ ids }) => {
    if (!ids || ids.length === 0) return { trashIds: [] };
    notices?.leave("mutation-started");
    const result = await action.run(() => deleteTransactionsApi(ids, organizationId), (error) => serverMessage(error) ?? DELETE_FAILED);
    if (result.skipped) return Promise.reject(Object.assign(new Error("busy"), { skipped: true }));
    if (!result.ok) {
      const trashIds = (result.error?.trashed ?? []).map((t) => t.trashId).filter(Boolean);
      if ((result.error?.trashed ?? []).length > 0) afterWrite(organizationId, reload);
      throw Object.assign(result.error ?? new Error(DELETE_FAILED), { trashIds });
    }
    afterWrite(organizationId, reload);
    return { trashIds: result.value.map((t) => t.trashId).filter(Boolean) };
  }, [action.run, organizationId, notices, reload]);

  const restore = useCallback(async ({ trashIds }) => {
    const todo = [...(trashIds ?? [])].reverse();
    if (todo.length === 0) return { restored: 0 };
    const result = await action.run(async () => {
      for (const id of todo) await restoreTrash(id, organizationId);
    }, (error) => serverMessage(error) ?? RESTORE_FAILED);
    if (result.skipped) return Promise.reject(Object.assign(new Error("busy"), { skipped: true }));
    // Falha no meio: as que já voltaram mudaram a tela; a recarga cobre as duas saídas.
    afterWrite(organizationId, reload);
    if (!result.ok) throw result.error;
    return { restored: todo.length };
  }, [action.run, organizationId, reload]);

  return { deleteTransactions, restore, pending: action.pending, error: action.error };
}
