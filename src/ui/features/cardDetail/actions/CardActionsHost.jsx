import { useCallback, useMemo, useState } from "react";

import { useUndoNotice } from "../../cards/model/hooks/useUndoNotice.js";
import { ACTION_KINDS, CardActionsContext } from "./useCardActions.js";

const need = (...values) => values.every((value) => value != null);

/**
 * Casca das ações de cartão (FE-T01): monta UMA vez por tela de Cartões e dá `useCardActions()` aos filhos.
 * Props:
 * - `organizationId`: organização em foco (toda escrita filtra por ela).
 * - `isMobile`: celular usa folha (`BottomSheet native`); computador usa gaveta/janela.
 * - `canReconcile`: papel + plano (`canConferir`); sem ele `openReconcile` não abre.
 * - `reload`: funções que recarregam os blocos afetados por uma escrita (fatura, histórico, "A pagar até"…).
 * - `onNewRefund({ card, transaction })`: abre o formulário de estorno pré-configurado (de FE-F07/App).
 * - `onOpenInstallments({ card, transaction })`: "Ver as N parcelas" (Extrato com a busca pela descrição, N34).
 * - `today`: data local `YYYY-MM-DD` (nunca `toISOString()`).
 */
export function CardActionsHost({ organizationId, isMobile = false, canReconcile = false, reload = [], onNewRefund, onOpenInstallments, today, children }) {
  const notices = useUndoNotice();
  const [active, setActive] = useState(null);
  const { leave } = notices;

  const open = useCallback((kind, args, required) => {
    if (!need(...required)) return;
    leave("flow-opened");
    setActive({ kind, args });
  }, [leave]);

  const close = useCallback(() => setActive(null), []);

  const value = useMemo(() => ({
    active,
    notices,
    organizationId,
    isMobile,
    canReconcile,
    reload,
    onNewRefund,
    onOpenInstallments,
    today,
    close,
    openPurchase: (args = {}) => open(ACTION_KINDS.purchase, args, [args.card, args.transaction]),
    openMarkPaid: (args = {}) => open(ACTION_KINDS.markPaid, args, [args.card, args.invoice]),
    openMoveInstallment: (args = {}) => open(ACTION_KINDS.move, args, [args.card, args.rows?.length ? args.rows : null]),
    openDeletePurchase: (args = {}) => open(ACTION_KINDS.delete, args, [args.card, args.transaction]),
    openRefund: (args = {}) => { if (need(args.card, args.transaction)) { leave("flow-opened"); setActive(null); onNewRefund?.(args); } },
    openReconcile: (args = {}) => { if (canReconcile) open(ACTION_KINDS.reconcile, args, [args.card]); },
  }), [active, notices, organizationId, isMobile, canReconcile, reload, onNewRefund, onOpenInstallments, today, close, open, leave]);

  return <CardActionsContext.Provider value={value}>{children}</CardActionsContext.Provider>;
}
