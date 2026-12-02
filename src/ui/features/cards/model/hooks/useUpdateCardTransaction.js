import { useCallback } from "react";
import { updateTransaction } from "../../../../../api/transactions";
import { afterWrite, useAction } from "./useUndoNotice.js";

export const EMPTY_DESCRIPTION = "Escreva uma descrição.";
export const SAVE_PURCHASE_FAILED = "Não foi possível salvar a compra.";

/**
 * Salvar categoria/descrição da compra (`PUT /transactions/{id}`; muda as N parcelas). Descrição vazia não faz pedido.
 * Sem Desfazer (§6). Sucesso: memória esquecida e só os blocos de `reload` recarregados. Erro: "Não foi possível salvar a compra."
 */
export function useUpdateCardTransaction({ organizationId, notices, reload = [] }) {
  const action = useAction();

  const save = useCallback(async ({ id, description, tagIds, date }) => {
    const text = typeof description === "string" ? description.trim() : description;
    if (text !== undefined && text === "") return { ok: false, message: EMPTY_DESCRIPTION, invalid: true };
    notices?.leave("mutation-started");
    const result = await action.run(
      () => updateTransaction(id, organizationId, { date, ...(text !== undefined ? { description: text } : {}), ...(tagIds ? { tag_ids: tagIds } : {}) }),
      () => SAVE_PURCHASE_FAILED,
    );
    if (result.ok) afterWrite(organizationId, reload);
    return result;
  }, [action.run, organizationId, notices, reload]);

  return { save, pending: action.pending, error: action.error };
}
