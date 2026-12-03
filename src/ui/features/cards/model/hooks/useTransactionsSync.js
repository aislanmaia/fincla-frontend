import { useEffect, useMemo, useRef } from "react";
import { afterWrite } from "./useUndoNotice.js";

/**
 * Costura entre as telas de Cartões e o resto do app (o painel oficial de Nova transação, a tela Transações, a Visão Geral).
 *
 * - `token` (o `transactionsRefreshToken` do App) muda quando algo foi salvo FORA de Cartões: esquece a memória da organização e
 *   recarrega os blocos (`reload` + `reloadOnToken`, este só para o que mutação própria já recarrega por outro caminho). O valor inicial não conta (a montagem já carrega).
 * - `writeReload` = `reload` + o aviso `onInvalidate` (o `onTransactionsInvalidate` do App): passe-o a toda mutação de Cartões
 *   (pagar, excluir, restaurar, mover, arquivar, estorno) para a tela Transações e a Visão Geral não ficarem velhas.
 */
export function useTransactionsSync({ organizationId, token = 0, reload, reloadOnToken = [], onInvalidate }) {
  const seen = useRef(token);
  const reloadRef = useRef(reload);
  reloadRef.current = [...reload, ...reloadOnToken];
  useEffect(() => {
    if (seen.current === token) return;
    seen.current = token;
    afterWrite(organizationId, reloadRef.current);
  }, [organizationId, token]);
  const invalidateRef = useRef(onInvalidate);
  invalidateRef.current = onInvalidate;
  return useMemo(() => [...reload, () => invalidateRef.current?.()], [reload]);
}
