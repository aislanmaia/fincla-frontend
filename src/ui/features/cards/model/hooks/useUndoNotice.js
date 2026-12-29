import { useCallback, useReducer, useRef, useState } from "react";
import { createUndoState, undoReducer } from "../undo.js";
import { forgetOrganization } from "./requestKey.js";

/** Aviso TO.01 de falha ao salvar (sem Desfazer). */
export const SAVE_FAILED_NOTICE = "Não foi possível salvar";

/** Código de negócio do erro do backend (`detail.error`), ou `null`. */
export const errorCode = (error) => error?.response?.data?.detail?.error ?? null;

/**
 * O aviso com "Desfazer" (N38, TO.01/TO.02), sobre `undo.js`. Um só aviso por vez; NÃO tem cronômetro: sai na próxima ação
 * (outra mutação, outro fluxo aberto, troca de rota) ou ao clicar em "Desfazer".
 * `notify({ id, text, undo: { run } | null })`; `leave(tipo)` com "flow-opened" | "route-changed" | "mutation-started".
 * `undo()` fecha o aviso e executa a operação inversa; se ela falha, o aviso vira "Não foi possível salvar" (sem Desfazer).
 */
export function useUndoNotice() {
  const [state, dispatch] = useReducer(undoReducer, undefined, createUndoState);
  const stateRef = useRef(state);
  stateRef.current = state;
  // O estado "de verdade" avança já no envio (o ref), não só na próxima renderização: dois cliques no mesmo tique veem o mesmo aviso uma vez só.
  const send = useCallback((event) => {
    stateRef.current = undoReducer(stateRef.current, event);
    dispatch(event);
  }, []);
  const notify = useCallback((notice) => send({ type: "notify", notice }), [send]);
  const expire = useCallback((id) => send({ type: "expired", id }), [send]);
  const leave = useCallback((type = "flow-opened") => send({ type }), [send]);
  const undo = useCallback(async () => {
    const notice = stateRef.current.notice;
    if (!notice?.undo?.run) return null;
    send({ type: "undo-clicked" });
    try {
      return await notice.undo.run();
    } catch (error) {
      send({ type: "notify", notice: { id: `${notice.id}:undo-failed`, text: SAVE_FAILED_NOTICE, undo: null } });
      return null;
    }
  }, [send]);
  return { notice: state.notice, notify, leave, undo, expire };
}

/**
 * Estado de uma ação de escrita: `pending` (o botão fica em espera; um 2º clique enquanto espera não faz outro pedido) e a
 * última mensagem de erro (a tela não muda: nada é reposto nem recarregado quando falha).
 */
export function useAction() {
  const [state, setState] = useState({ pending: false, error: null });
  const busy = useRef(false);
  const run = useCallback(async (task, messageFor) => {
    if (busy.current) return { ok: false, skipped: true };
    busy.current = true;
    setState({ pending: true, error: null });
    try {
      const value = await task();
      setState({ pending: false, error: null });
      return { ok: true, value };
    } catch (error) {
      const message = messageFor(error);
      setState({ pending: false, error: message });
      return { ok: false, error, message };
    } finally {
      busy.current = false;
    }
  }, []);
  return { ...state, run };
}

/** Depois de uma escrita que deu certo: esquece a memória da organização (revisita nunca mostra o número de antes) e recarrega só os blocos afetados. */
export function afterWrite(organizationId, reloads = []) {
  forgetOrganization(organizationId);
  for (const reload of reloads) reload?.();
}
