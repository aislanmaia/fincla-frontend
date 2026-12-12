import { useCallback } from "react";
import { useKeyedResource } from "../../../cards/model/hooks/requestKey.js";
import { afterWrite, useAction } from "../../../cards/model/hooks/useUndoNotice.js";
import { dismissAdoptionCandidates, listAdoptionCandidates, newUndoKey, replayUndo, undismissAdoptionCandidates } from "../../../../../api/debts";
import { debtRequestKey } from "../debtFormat.js";
import { useRefetchOnDebtChange } from "./debtInvalidation.js";
import { errorMessage } from "../debtMessages.js";

const present = (v) => v !== undefined && v !== null && v !== "";

/**
 * E8 (candidatas a adoção) + E28 ("Agora não" / desfazer).
 * `installmentAmount`, `dueDay` e `currency` vão os três juntos ou nenhum (R-A4 do BE): pela metade, `idle` e nada é pedido.
 * `dismiss(ids)` / `undismiss(ids)`: escrita, depois esquece a memória da organização e recarrega a lista; devolve
 * `{ ok, value, undo: { run } }` com o Desfazer que reenvia o `undo` do BE (R-G13). Falha: a lista não muda e vem `actionError`.
 */
export function useAdoptionCandidates({ organizationId, installmentAmount, dueDay, currency, nextDueDate, includeDismissed = false, enabled = true } = {}) {
  const filled = [installmentAmount, dueDay, currency].filter(present).length;
  const complete = filled === 0 || filled === 3;
  const query = filled === 3
    ? { installmentAmount, dueDay, currency, nextDueDate: present(nextDueDate) ? nextDueDate : undefined, includeDismissed }
    : { includeDismissed, nextDueDate: present(nextDueDate) ? nextDueDate : undefined };
  const key = complete
    ? debtRequestKey("adoption", organizationId, query.installmentAmount ?? null, query.dueDay ?? null, query.currency ?? null, query.nextDueDate ?? null, !!includeDismissed)
    : null;
  const resource = useKeyedResource({ key, load: () => listAdoptionCandidates(organizationId, query), enabled });
  const action = useAction();
  const { reload } = resource;
  useRefetchOnDebtChange({ organizationId, reload, enabled: enabled && complete });

  const write = useCallback(async (request, seriesIds) => {
    const out = await action.run(() => request(organizationId, seriesIds), (error) => errorMessage(error).text);
    if (!out.ok) return out;
    afterWrite(organizationId, [reload]);
    // A chave nasce com o Desfazer e vale para todo toque nele: toque duplo ou retry reenviam a MESMA chave.
    const undoKey = out.value?.undo ? newUndoKey() : null;
    const undo = undoKey
      ? { run: async () => { const value = await replayUndo(organizationId, out.value.undo, { idempotencyKey: undoKey }); afterWrite(organizationId, [reload]); return value; } }
      : null;
    return { ...out, undo };
  }, [action, organizationId, reload]);

  const dismiss = useCallback((seriesIds) => write(dismissAdoptionCandidates, seriesIds), [write]);
  const undismiss = useCallback((seriesIds) => write(undismissAdoptionCandidates, seriesIds), [write]);

  return { ...resource, dismiss, undismiss, pending: action.pending, actionError: action.error };
}
