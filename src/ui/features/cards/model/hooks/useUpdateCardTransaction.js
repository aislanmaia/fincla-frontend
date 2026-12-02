import { useCallback } from "react";
import { updateTransaction } from "../../../../../api/transactions";
import { afterWrite, useAction } from "./useUndoNotice.js";

export const EMPTY_DESCRIPTION = "Escreva uma descrição.";
export const SAVE_PURCHASE_FAILED = "Não foi possível salvar a compra.";

/**
 * Data que o `PUT` leva: a da COMPRA. Parcela de cartão guarda o vencimento dela em `date`; mandar essa data fazia a edição virar data
 * de compra e deslocava o cronograma inteiro. Parcela → `installment_info[0].purchase_date` (às 12h, como o formulário); demais, a data original.
 */
export function purchaseDateForSave(transaction) {
  const raw = transaction?.installment_info?.[0]?.purchase_date;
  const ymd = typeof raw === "string" ? raw.slice(0, 10) : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? `${ymd}T12:00:00` : transaction?.date;
}

/**
 * Salvar categoria/descrição da compra (`PUT /transactions/{id}`; muda as N parcelas). Recebe a TRANSAÇÃO (a data sai dela, nunca solta).
 * Descrição vazia não faz pedido. Sem Desfazer (§6). Sucesso: memória esquecida e só os blocos de `reload` recarregados.
 * Erro: "Não foi possível salvar a compra."
 */
export function useUpdateCardTransaction({ organizationId, notices, reload = [] }) {
  const action = useAction();

  const save = useCallback(async ({ transaction, description, tagIds }) => {
    const text = typeof description === "string" ? description.trim() : description;
    if (text !== undefined && text === "") return { ok: false, message: EMPTY_DESCRIPTION, invalid: true };
    notices?.leave("mutation-started");
    const result = await action.run(
      () => updateTransaction(transaction.id, organizationId, { date: purchaseDateForSave(transaction), ...(text !== undefined ? { description: text } : {}), ...(tagIds ? { tag_ids: tagIds } : {}) }),
      () => SAVE_PURCHASE_FAILED,
    );
    if (result.ok) afterWrite(organizationId, reload);
    return result;
  }, [action.run, organizationId, notices, reload]);

  return { save, pending: action.pending, error: action.error };
}
