import { useCallback, useRef } from "react";
import { deleteCreditCard, getCardCounts, updateCreditCard } from "../../../../../api/creditCards";
import { cardShortName, cardTitle } from "../cardLabels.js";
import { afterWrite, useAction } from "./useUndoNotice.js";

export const ARCHIVE_FAILED = "Não foi possível arquivar o cartão.";
export const UNARCHIVE_FAILED = "Não foi possível desarquivar o cartão.";
export const DELETE_FAILED = "Não foi possível excluir o cartão.";

/**
 * Arquivar, desarquivar e excluir cartão (BE-12, T162). `reload` e `reloadAlerts` = os blocos da carteira, dos totais e dos avisos que a tela passa
 * (a lista de cartões, os compromissos, os avisos); todos recarregam depois de qualquer escrita que deu certo, e a memória da organização é esquecida.
 * - `archive`: aviso "{Cartão} ••{final} arquivado"; Desfazer = desarquivar. `unarchive`: "{Cartão} de volta à carteira"; Desfazer = arquivar.
 * - Erro: a mensagem da §6, sem aviso e sem recarregar. Um Desfazer que falha vira "Não foi possível salvar".
 * - `loadCounts(card)`: as contagens da confirmação ({invoices_count, purchases_count}). Se falha, `counts: null` (a frase sai sem números, §5).
 * - `remove(card)`: SÓ o `DELETE` (sem contagem, sem Desfazer: a confirmação já foi feita). Erro: "Não foi possível excluir o cartão.".
 */
export function useCardArchive({ organizationId, notices, reload = [], reloadAlerts = [] }) {
  const action = useAction();
  const reloadsRef = useRef([]);
  reloadsRef.current = [...reload, ...reloadAlerts];
  const setArchived = useCallback((card, archived) => updateCreditCard(card.id, { organization_id: organizationId, archived }), [organizationId]);

  const change = useCallback(async (card, archived) => {
    notices.leave("mutation-started");
    const result = await action.run(() => setArchived(card, archived), () => (archived ? ARCHIVE_FAILED : UNARCHIVE_FAILED));
    if (!result.ok) return result;
    afterWrite(organizationId, reloadsRef.current);
    notices.notify({
      id: `archive:${card.id}:${archived}`,
      text: archived ? `${cardTitle(card)} arquivado` : `${cardShortName(card)} de volta à carteira`,
      undo: { run: async () => { await setArchived(card, !archived); afterWrite(organizationId, reloadsRef.current); } },
    });
    return result;
  }, [action.run, setArchived, notices, organizationId]);

  const archive = useCallback((card) => change(card, true), [change]);
  const unarchive = useCallback((card) => change(card, false), [change]);

  const loadCounts = useCallback(async (card) => {
    try {
      return { ok: true, counts: await getCardCounts(card.id, organizationId) };
    } catch (error) {
      return { ok: false, counts: null, error };
    }
  }, [organizationId]);

  const remove = useCallback(async (card) => {
    notices.leave("mutation-started");
    const result = await action.run(() => deleteCreditCard(card.id, organizationId), () => DELETE_FAILED);
    if (result.ok) afterWrite(organizationId, reloadsRef.current);
    return result;
  }, [action.run, notices, organizationId]);

  return { archive, unarchive, loadCounts, remove, pending: action.pending, error: action.error };
}
