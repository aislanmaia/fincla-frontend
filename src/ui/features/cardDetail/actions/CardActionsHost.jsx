import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { UndoToast } from "../../transactions/UndoToast.jsx";
import { MarkPaidDialog } from "../../invoiceDashboard/PayControls.jsx";
import { PARTIAL_DELETE_NOTICE, serverRefusal } from "../../cardTransactions/ledgerActions.js";
import { installmentOf } from "../../cardTransactions/ledgerModel.js";
import { toCents } from "../../cards/model/format.js";
import { listTransactions } from "../../../../api/transactions";
import { requestKey, useKeyedResource } from "../../cards/model/hooks/requestKey.js";
import { useCardArchive } from "../../cards/model/hooks/useCardArchive.js";
import { useAccountsForPayment } from "../../cards/model/hooks/useAccountsForPayment.js";
import { useInvoiceHistory } from "../../cards/model/hooks/useInvoiceHistory.js";
import { usePaidDates } from "../../cards/model/hooks/usePaidDates.js";
import { useInvoicePayment } from "../../cards/model/hooks/useInvoicePayment.js";
import { useDeleteTransactions } from "../../cards/model/hooks/useDeleteTransactions.js";
import { useMoveInstallment } from "../../cards/model/hooks/useMoveInstallment.js";
import { SAVE_FAILED_NOTICE, afterWrite, useUndoNotice } from "../../cards/model/hooks/useUndoNotice.js";
import { invoiceKey, paidInvoiceEffects } from "../../cards/model/moveInstallment.js";
import { deleteNoticeText } from "../../cards/model/undo.js";
import { ArchiveSurface, ArchivedSurface } from "./ArchiveSurfaces.jsx";
import { moveBefore, MoveInstallmentDialog } from "./MoveInstallmentDialog.jsx";
import { PaidEffectDialog } from "./PaidEffectDialog.jsx";
import { PurchasePanel } from "./PurchasePanel.jsx";
import { ReconcileDialog } from "./ReconcileDialog.jsx";
import { ACTION_KINDS, CardActionsContext, useCardActions } from "./useCardActions.js";

const need = (...values) => values.every((value) => value != null);

/**
 * N36a para excluir: as faturas PAGAS que perdem parcelas desta compra, pela fatura REAL de cada parcela (`inventory`: as linhas da
 * série lidas do servidor; à vista = a própria linha). `null` = não dá para saber (inventário incompleto, linha sem fatura, fatura mais
 * antiga que o histórico lido, leitura falhou): quem chama PERGUNTA antes de excluir, nunca exclui direto. `[]` = nenhuma paga.
 * `window` = menor chave de fatura que o histórico cobre; antes dela não há como dizer se estava paga.
 */
export function deleteEffects({ transaction, inventory, history, window, accountNames, cardAccountId, currency }) {
  const part = installmentOf(transaction);
  const rows = part ? inventory : [transaction];
  if (!Array.isArray(rows) || rows.length === 0 || window == null) return null;
  if (part && rows.length !== part.total_installments) return null;
  const before = moveBefore({ history, byInvoice: [] });
  const deltas = {};
  for (const row of rows) {
    const inv = row.invoice;
    if (!inv || inv.year == null || inv.month == null) return null;
    const key = invoiceKey(inv);
    if (key < window) return null;
    const cents = toCents((installmentOf(row) ?? { amount: row.value }).amount);
    if (cents == null) return null;
    if (before[key]?.status === "paid") deltas[key] = (deltas[key] ?? 0) - cents;
  }
  return paidInvoiceEffects({ deltas, before, accountNames, cardAccountId, currency });
}

/** As linhas da série da compra parcelada (mesma `series_id`) no cartão: o inventário com a fatura real de cada parcela. */
function useSeriesInventory({ organizationId, card, transaction, enabled }) {
  const part = installmentOf(transaction);
  const seriesId = transaction.series_id ?? null;
  const on = enabled && Boolean(part) && seriesId != null && Boolean(organizationId);
  const resource = useKeyedResource({
    key: on ? requestKey("series-inventory", organizationId, card.id, seriesId) : null,
    load: () => listTransactions({ organization_id: organizationId, credit_card_id: card.id, description: transaction.description, limit: 100, page: 1, sort_by: "date", sort_order: "asc" }),
  });
  const rows = resource.status === "ready" ? (resource.data?.data ?? []).filter((row) => row.series_id != null && String(row.series_id) === String(seriesId)) : null;
  return { status: on ? resource.status : "ready", rows: on ? rows : null };
}

/** "Excluir a compra": direto com Desfazer, ou com a confirmação JN.24 quando há parcela em fatura paga OU não dá para saber. */
function DeleteSurface({ card, transaction }) {
  const ctx = useCardActions();
  const { organizationId, isMobile, today, notices, reload, deleteTransactions, restore, close } = ctx;
  const history = useInvoiceHistory({ organizationId, card, months: 24, today });
  const accounts = useAccountsForPayment({ organizationId, card, paidDate: null });
  const inventory = useSeriesInventory({ organizationId, card, transaction, enabled: true });
  // Só as faturas que esta compra toca precisam da data de pagamento (o histórico não a traz).
  const touched = useMemo(() => (inventory.status === "ready" ? (installmentOf(transaction) ? inventory.rows : [transaction]) : null)?.map((row) => row.invoice).filter((inv) => inv?.year != null && inv?.month != null).map(invoiceKey) ?? [], [inventory.status, inventory.rows, transaction]);
  const paidDates = usePaidDates({ organizationId, card, invoices: history.invoices, only: touched });
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  const settled = (status) => status === "ready" || status === "error";
  const ready = settled(history.status) && settled(inventory.status);
  const accountNames = useMemo(() => Object.fromEntries((accounts.options ?? []).filter((a) => a.name).map((a) => [a.id, a.name])), [accounts.options]);
  const effects = useMemo(() => {
    if (!ready || history.status !== "ready" || inventory.status !== "ready") return null;
    const keys = (history.rows ?? []).filter((r) => r.year != null && r.month != null).map((r) => invoiceKey(r)).sort();
    return deleteEffects({ transaction, inventory: inventory.rows, history: paidDates.invoices, window: keys[0] ?? null, accountNames, cardAccountId: card.account_id ?? null, currency: card.currency });
  }, [ready, history.status, history.rows, paidDates.invoices, inventory.status, inventory.rows, transaction, accountNames, card.account_id, card.currency]);

  const run = useCallback(async () => {
    if (started.current) return;
    started.current = true;
    setBusy(true);
    notices.leave("mutation-started");
    try {
      const { trashIds } = await deleteTransactions({ ids: [transaction.id] });
      afterWrite(organizationId, reload);
      // Sem lixeira (trashIds vazio) não há o que desfazer: o aviso não oferece o Desfazer.
      notices.notify({
        id: `delete:${card.id}:${transaction.id}`,
        text: deleteNoticeText({ count: 1, installment: Boolean(installmentOf(transaction)) }),
        undo: trashIds.length > 0 ? { run: async () => { await restore({ trashIds }); afterWrite(organizationId, reload); } } : null,
      });
    } catch (error) {
      // O erro traz `.trashIds` do que já foi para a lixeira: o aviso mostra a falha com o Desfazer dessas e a tela recarrega.
      const trashIds = Array.isArray(error?.trashIds) ? error.trashIds : [];
      if (trashIds.length > 0) {
        afterWrite(organizationId, reload);
        notices.notify({ id: `delete-partial:${transaction.id}`, text: PARTIAL_DELETE_NOTICE, undo: { run: async () => { await restore({ trashIds }); afterWrite(organizationId, reload); } } });
      } else {
        notices.notify({ id: `delete-failed:${transaction.id}`, text: serverRefusal(error) ?? SAVE_FAILED_NOTICE, undo: null });
      }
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
  if (kind === ACTION_KINDS.archive) return <ArchiveSurface key={args.card.id} card={args.card} />;
  if (kind === ACTION_KINDS.archived) return <ArchivedSurface />;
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
 * - `registerRefundListener(fn) → desfaz`: o `App` avisa quando a Nova transação criou um estorno (`fn({ id })`); aqui vira o aviso "Estorno lançado" com Desfazer (T161), que apaga o estorno.
 * - `onOpenInstallments({ card, transaction })`: "Ver as N parcelas" (Extrato com a busca pela descrição, N34).
 * - `onReconcileFile({ card, invoice, file })`: entrega o arquivo de "Conferir fatura" ao fluxo de conciliação existente.
 * - `deleteTransactions({ ids }) → { trashIds }` e `restore({ trashIds })`: exclusão com lixeira (BE-13) e o Desfazer dela. Quem monta o host
 *   entrega os do `useDeleteTransactions`.
 * - `reloadAlerts`: recarga dos avisos (arquivar e desarquivar tiram o cartão deles); soma-se a `reload` no `useCardArchive` que o host monta.
 * - `onOpenArchivedCard({ card })`: "Faturas" de um cartão arquivado (a tela abre o cartão em modo só leitura).
 * - `openArchiveCard({ card })` e `openArchivedCards()`: o diálogo "Arquivar {cartão}?" (contagens do servidor e `pendingInvoice` = fatura aberta,
 *   fechada ou vencida, calculada AQUI pelo histórico do cartão, TI.102) e a gaveta "Cartões arquivados" (`include_archived`, §5).
 * - `routeKey`: identifica a rota da tela (cartão, aba, fatura; NÃO os filtros da URL, que são a própria ação que avisa). Quando muda, o aviso com Desfazer sai (N38).
 * - `today`: data local `YYYY-MM-DD` (nunca `toISOString()`).
 */
export function CardActionsHost({ organizationId, isMobile = false, canReconcile = false, reload = [], reloadAlerts = [], reloadAccounts = [], onNewRefund, registerRefundListener, onOpenArchivedCard, onOpenInstallments, onReconcileFile, deleteTransactions, restore, today, routeKey = null, children }) {
  const notices = useUndoNotice();
  const [active, setActive] = useState(null);
  const { leave } = notices;
  // N38: trocar de rota (outra fatura, outra aba, outro cartão em foco) tira o aviso. A 1ª leitura não conta.
  const lastRoute = useRef(routeKey);
  useEffect(() => {
    if (lastRoute.current === routeKey) return;
    lastRoute.current = routeKey;
    leave("route-changed");
  }, [routeKey, leave]);
  const archivedReload = useRef(null);
  const reloadArchived = useCallback(() => archivedReload.current?.(), []);
  // T161: o estorno saiu do painel oficial (fora desta tela); o aviso é daqui. Desfazer = apagar o estorno criado (vai para a lixeira).
  const refundTrash = useDeleteTransactions({ organizationId, reload });
  const refundTrashRef = useRef(refundTrash);
  refundTrashRef.current = refundTrash;
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const { notify } = notices;
  useEffect(() => {
    if (!registerRefundListener) return undefined;
    return registerRefundListener((created) => {
      const id = created?.id;
      if (id == null) return;
      notify({ id: `refund:${id}`, text: "Estorno lançado", undo: { run: async () => { await refundTrashRef.current.deleteTransactions({ ids: [id] }); afterWrite(organizationId, reloadRef.current); } } });
    });
  }, [registerRefundListener, notify, organizationId]);
  const cardArchive = useCardArchive({ organizationId, notices, reload: useMemo(() => [...reload, reloadArchived], [reload, reloadArchived]), reloadAlerts });

  const open = useCallback((kind, args, required) => {
    if (!need(...required)) return;
    leave("flow-opened");
    setActive({ kind, args });
  }, [leave]);

  const close = useCallback(() => setActive(null), []);

  const value = useMemo(() => ({
    active, notices, cardArchive, archivedReload, onOpenArchivedCard, organizationId, isMobile, canReconcile, reload, reloadAccounts, onNewRefund, onOpenInstallments, onReconcileFile, deleteTransactions, restore, today, close,
    openPurchase: (args = {}) => open(ACTION_KINDS.purchase, args, [args.card, args.transaction]),
    openMarkPaid: (args = {}) => open(ACTION_KINDS.markPaid, args, [args.card, args.invoice]),
    openMoveInstallment: (args = {}) => open(ACTION_KINDS.move, args, [args.card, args.rows?.length ? args.rows : null]),
    openDeletePurchase: (args = {}) => open(ACTION_KINDS.delete, args, [args.card, args.transaction]),
    openRefund: (args = {}) => { if (need(args.card, args.transaction)) { leave("flow-opened"); setActive(null); onNewRefund?.(args); } },
    openArchiveCard: (args = {}) => open(ACTION_KINDS.archive, args, [args.card]),
    openArchivedCards: () => open(ACTION_KINDS.archived, {}, []),
    openReconcile: (args = {}) => { if (canReconcile) open(ACTION_KINDS.reconcile, args, [args.card]); },
  }), [active, notices, cardArchive, onOpenArchivedCard, organizationId, isMobile, canReconcile, reload, reloadAccounts, onNewRefund, onOpenInstallments, onReconcileFile, deleteTransactions, restore, today, close, open, leave]);

  const notice = notices.notice;
  return (
    <CardActionsContext.Provider value={value}>
      {children}
      <Surface active={active} />
      <UndoToast toast={notice ? { id: notice.id, label: notice.text } : null} onUndo={notice?.undo ? () => notices.undo() : undefined} ttlMs={null} variant="cards" isMobile={isMobile} />
    </CardActionsContext.Provider>
  );
}
