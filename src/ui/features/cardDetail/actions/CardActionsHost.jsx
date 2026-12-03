import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { MarkPaidDialog } from "../../invoiceDashboard/PayControls.jsx";
import { installmentOf } from "../../cardTransactions/ledgerModel.js";
import { addMonths, toCents } from "../../cards/model/format.js";
import { useAccountsForPayment } from "../../cards/model/hooks/useAccountsForPayment.js";
import { useFutureCommitments } from "../../cards/model/hooks/useFutureCommitments.js";
import { useInvoiceHistory } from "../../cards/model/hooks/useInvoiceHistory.js";
import { useInvoicePayment } from "../../cards/model/hooks/useInvoicePayment.js";
import { useMoveInstallment } from "../../cards/model/hooks/useMoveInstallment.js";
import { SAVE_FAILED_NOTICE, afterWrite, useUndoNotice } from "../../cards/model/hooks/useUndoNotice.js";
import { invoiceKey, paidInvoiceEffects } from "../../cards/model/moveInstallment.js";
import { deleteNoticeText } from "../../cards/model/undo.js";
import { moveBefore, MoveInstallmentDialog } from "./MoveInstallmentDialog.jsx";
import { PaidEffectDialog } from "./PaidEffectDialog.jsx";
import { PurchasePanel } from "./PurchasePanel.jsx";
import { ReconcileDialog } from "./ReconcileDialog.jsx";
import { ACTION_KINDS, CardActionsContext, useCardActions } from "./useCardActions.js";

const need = (...values) => values.every((value) => value != null);

/**
 * N36a para excluir: as faturas PAGAS que perdem parcelas desta compra. A lista de parcelas pagas vem de
 * `by_invoice[].installments[].paid_installment_numbers`; a fatura de cada uma é a da parcela aberta andando `p − n` meses
 * (cronograma regular). `null` = não dá para saber (leitura falhou): quem chama pergunta antes de excluir.
 */
export function deleteEffects({ transaction, history, byInvoice, accountNames, cardAccountId, currency }) {
  const part = installmentOf(transaction);
  if (!part || !transaction.invoice || !Array.isArray(byInvoice)) return null;
  let paid = null;
  for (const entry of byInvoice) {
    const hit = (entry.installments ?? []).find((i) => transaction.series_id != null && String(i.series_id) === String(transaction.series_id));
    if (hit && Array.isArray(hit.paid_installment_numbers)) { paid = hit.paid_installment_numbers; break; }
  }
  if (!paid) return [];
  const before = moveBefore({ history, byInvoice });
  const each = toCents(part.amount);
  const deltas = {};
  for (const p of paid) {
    const key = invoiceKey(addMonths(transaction.invoice, p - part.installment_number));
    if (before[key]?.status === "paid" && each != null) deltas[key] = (deltas[key] ?? 0) - each;
  }
  return paidInvoiceEffects({ deltas, before, accountNames, cardAccountId, currency });
}

/** "Excluir a compra": direto com Desfazer, ou com a confirmação JN.24 quando há parcela em fatura paga. */
function DeleteSurface({ card, transaction }) {
  const ctx = useCardActions();
  const { organizationId, isMobile, today, notices, reload, deleteTransactions, restore, close } = ctx;
  const history = useInvoiceHistory({ organizationId, card, months: 24, today });
  const commitments = useFutureCommitments({ organizationId, card });
  const accounts = useAccountsForPayment({ organizationId, card, paidDate: null });
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  const settled = (r) => r.status === "ready" || r.status === "error";
  const ready = settled(history) && settled(commitments);
  const accountNames = useMemo(() => Object.fromEntries((accounts.options ?? []).filter((a) => a.name).map((a) => [a.id, a.name])), [accounts.options]);
  const effects = useMemo(() => {
    if (!ready || history.status === "error" || commitments.status === "error") return null;
    return deleteEffects({ transaction, history: history.invoices, byInvoice: commitments.byInvoice, accountNames, cardAccountId: card.account_id ?? null, currency: card.currency });
  }, [ready, history.status, history.invoices, commitments.status, commitments.byInvoice, transaction, accountNames, card.account_id, card.currency]);

  const run = useCallback(async () => {
    if (started.current) return;
    started.current = true;
    setBusy(true);
    notices.leave("mutation-started");
    try {
      if (!deleteTransactions) throw new Error("deleteTransactions não foi injetado no host");
      const { trashIds } = await deleteTransactions({ ids: [transaction.id] });
      afterWrite(organizationId, reload);
      notices.notify({
        id: `delete:${card.id}:${transaction.id}`,
        text: deleteNoticeText({ count: 1, installment: Boolean(installmentOf(transaction)) }),
        undo: { run: async () => { await restore({ trashIds }); afterWrite(organizationId, reload); } },
      });
    } catch {
      notices.notify({ id: `delete-failed:${transaction.id}`, text: SAVE_FAILED_NOTICE, undo: null });
    }
    close();
  }, [notices, deleteTransactions, restore, transaction, card.id, organizationId, reload, close]);

  const direct = ready && Array.isArray(effects) && effects.length === 0;
  useEffect(() => { if (direct) run(); }, [direct, run]);
  if (!ready || direct) return null;
  return (
    <PaidEffectDialog title={`Excluir ${transaction.description}?`} effects={effects ?? []} isMobile={isMobile} busy={busy}
      onConfirm={run} onClose={close} />
  );
}

function MarkPaidSurface({ card, invoice }) {
  const ctx = useCardActions();
  const payment = useInvoicePayment({ organizationId: ctx.organizationId, card, notices: ctx.notices, reload: ctx.reload });
  return <MarkPaidDialog card={card} invoice={invoice} organizationId={ctx.organizationId} isMobile={ctx.isMobile} today={ctx.today} payment={payment} onClose={ctx.close} />;
}

function MoveSurface({ card, rows, scope }) {
  const ctx = useCardActions();
  const move = useMoveInstallment({ organizationId: ctx.organizationId, card, notices: ctx.notices, reload: ctx.reload, reloadAccounts: ctx.reloadAccounts });
  return <MoveInstallmentDialog card={card} rows={rows} scope={scope} organizationId={ctx.organizationId} isMobile={ctx.isMobile} today={ctx.today} move={move} onClose={ctx.close} />;
}

function PurchaseSurface({ card, transaction }) {
  const ctx = useCardActions();
  return (
    <PurchasePanel card={card} transaction={transaction} organizationId={ctx.organizationId} isMobile={ctx.isMobile} today={ctx.today} notices={ctx.notices} reload={ctx.reload}
      onMove={(tx) => ctx.openMoveInstallment({ card, rows: [tx] })}
      onRefund={(tx) => ctx.openRefund({ card, transaction: tx })}
      onDelete={(tx) => ctx.openDeletePurchase({ card, transaction: tx })}
      onSeeInstallments={(tx) => { ctx.close(); ctx.onOpenInstallments?.({ card, transaction: tx }); }}
      onClose={ctx.close} />
  );
}

function ReconcileSurface({ card, invoice }) {
  const ctx = useCardActions();
  return <ReconcileDialog card={card} isMobile={ctx.isMobile} onFile={(file) => { ctx.close(); ctx.onReconcileFile?.({ card, invoice, file }); }} onClose={ctx.close} />;
}

function Surface({ active }) {
  if (!active) return null;
  const { kind, args } = active;
  if (kind === ACTION_KINDS.purchase) return <PurchaseSurface key={args.transaction.id} card={args.card} transaction={args.transaction} />;
  if (kind === ACTION_KINDS.markPaid) return <MarkPaidSurface card={args.card} invoice={args.invoice} />;
  if (kind === ACTION_KINDS.move) return <MoveSurface card={args.card} rows={args.rows} scope={args.scope} />;
  if (kind === ACTION_KINDS.delete) return <DeleteSurface key={args.transaction.id} card={args.card} transaction={args.transaction} />;
  if (kind === ACTION_KINDS.reconcile) return <ReconcileSurface card={args.card} invoice={args.invoice} />;
  return null;
}

/**
 * Casca das ações de cartão (FE-T01): monta UMA vez por tela de Cartões e dá `useCardActions()` aos filhos; desenha a gaveta, as
 * janelas e as folhas que `active` pede. Props:
 * - `organizationId`: organização em foco (toda escrita filtra por ela).
 * - `isMobile`: celular usa folha (`BottomSheet native`); computador usa gaveta/janela.
 * - `canReconcile`: papel + plano (`canConferir`); sem ele `openReconcile` não abre.
 * - `reload`: funções que recarregam os blocos afetados por uma escrita (fatura, histórico, "A pagar até"…).
 * - `reloadAccounts`: recarrega o bloco de saldo/contas; mover e Desfazer o chamam quando há fatura paga em qualquer ponta (BE-7).
 * - `onNewRefund({ card, transaction })`: abre o formulário de estorno pré-configurado (de FE-F07/App).
 * - `onOpenInstallments({ card, transaction })`: "Ver as N parcelas" (Extrato com a busca pela descrição, N34).
 * - `onReconcileFile({ card, invoice, file })`: entrega o arquivo de "Conferir fatura" ao fluxo de conciliação existente.
 * - `deleteTransactions({ ids }) → { trashIds }` e `restore({ trashIds })`: exclusão com lixeira (BE-13) e o Desfazer dela. Injetados
 *   até o `useDeleteTransactions` (P-F2) existir; sem eles "Excluir a compra" avisa "Não foi possível salvar" e não apaga nada.
 * - `today`: data local `YYYY-MM-DD` (nunca `toISOString()`).
 */
export function CardActionsHost({ organizationId, isMobile = false, canReconcile = false, reload = [], reloadAccounts = [], onNewRefund, onOpenInstallments, onReconcileFile, deleteTransactions, restore, today, children }) {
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
    active, notices, organizationId, isMobile, canReconcile, reload, reloadAccounts, onNewRefund, onOpenInstallments, onReconcileFile, deleteTransactions, restore, today, close,
    openPurchase: (args = {}) => open(ACTION_KINDS.purchase, args, [args.card, args.transaction]),
    openMarkPaid: (args = {}) => open(ACTION_KINDS.markPaid, args, [args.card, args.invoice]),
    openMoveInstallment: (args = {}) => open(ACTION_KINDS.move, args, [args.card, args.rows?.length ? args.rows : null]),
    openDeletePurchase: (args = {}) => open(ACTION_KINDS.delete, args, [args.card, args.transaction]),
    openRefund: (args = {}) => { if (need(args.card, args.transaction)) { leave("flow-opened"); setActive(null); onNewRefund?.(args); } },
    openReconcile: (args = {}) => { if (canReconcile) open(ACTION_KINDS.reconcile, args, [args.card]); },
  }), [active, notices, organizationId, isMobile, canReconcile, reload, reloadAccounts, onNewRefund, onOpenInstallments, onReconcileFile, deleteTransactions, restore, today, close, open, leave]);

  return <CardActionsContext.Provider value={value}>{children}<Surface active={active} /></CardActionsContext.Provider>;
}
