import { useCallback, useMemo } from "react";

import { requestKey, useKeyedResource } from "../../cards/model/hooks/requestKey.js";
import { useInvoiceHistory } from "../../cards/model/hooks/useInvoiceHistory.js";
import { afterWrite } from "../../cards/model/hooks/useUndoNotice.js";
import { cardTitle } from "../../cards/model/cardLabels.js";
import { compareInvoice } from "../../cards/model/format.js";
import { invoiceSituation } from "../../cards/model/invoiceStatus.js";
import { ArchiveCardDialog } from "../../cardHome/archive/ArchiveCardDialog.jsx";
import { ArchivedCardsPanel } from "../../cardHome/archive/ArchivedCardsPanel.jsx";
import { getCardCounts, listArchivedCards } from "./archiveReads.js";
import { useCardActions } from "./useCardActions.js";

const UNPAID = new Set(["open", "closed", "overdue"]);

/**
 * TI.102: a fatura que o cartão ainda deve, para o aviso do arquivar. Só entram faturas com valor a pagar e sem pagamento (aberta,
 * fechada ou vencida; vazia, sem valor e paga não). A VENCIDA mais antiga vem primeiro; sem vencida, a mais recente. `null` = nenhuma.
 */
export function pendingInvoiceOf(invoices, today) {
  const unpaid = (invoices ?? [])
    .filter((inv) => inv.month != null && inv.totalCents != null && inv.totalCents > 0 && UNPAID.has(invoiceSituation(inv, today).kind))
    .sort(compareInvoice);
  const pick = unpaid.find((inv) => invoiceSituation(inv, today).kind === "overdue") ?? unpaid[unpaid.length - 1];
  return pick ? { month: pick.month, totalCents: pick.totalCents } : null;
}

/** "Arquivar o cartão": o host lê as contagens e a fatura pendente (histórico do cartão); a escrita (`archiveCard`) vem injetada. */
export function ArchiveSurface({ card }) {
  const ctx = useCardActions();
  const { organizationId, isMobile, today, notices, reload, archiveCard, unarchiveCard, close } = ctx;
  const history = useInvoiceHistory({ organizationId, card, months: 24, today });
  const pendingInvoice = useMemo(() => (history.status === "ready" ? pendingInvoiceOf(history.invoices, today) : null), [history.status, history.invoices, today]);
  const loadCounts = useCallback(() => getCardCounts(card.id, organizationId), [card.id, organizationId]);
  const onConfirm = useCallback(async () => {
    try {
      if (!archiveCard) return { ok: false };
      const result = await archiveCard({ card });
      if (result?.ok === false) return result;
    } catch { return { ok: false }; }
    afterWrite(organizationId, reload);
    notices.notify({
      id: `archive:${card.id}`,
      text: `${cardTitle(card)} arquivado`,
      undo: { run: async () => { try { const back = await unarchiveCard?.({ card }); if (!unarchiveCard || back?.ok === false) throw new Error("undo failed"); } finally { afterWrite(organizationId, reload); } } },
    });
    return { ok: true };
  }, [archiveCard, unarchiveCard, card, organizationId, reload, notices]);
  return <ArchiveCardDialog card={card} loadCounts={loadCounts} pendingInvoice={pendingInvoice} isMobile={isMobile} onConfirm={onConfirm} onClose={close} />;
}

/** "Cartões arquivados": a lista vem de `GET /credit-cards?include_archived=true`; desarquivar usa `unarchiveCard` injetada. */
export function ArchivedSurface() {
  const ctx = useCardActions();
  const { organizationId, isMobile, today, notices, reload, archiveCard, unarchiveCard, onOpenArchivedCard, close } = ctx;
  const list = useKeyedResource({ key: organizationId ? requestKey("archived-cards", organizationId) : null, load: () => listArchivedCards(organizationId) });
  const onUnarchive = useCallback(async (card) => {
    try {
      if (!unarchiveCard) return { ok: false };
      const result = await unarchiveCard({ card });
      if (result?.ok === false) return result;
    } catch { return { ok: false }; }
    afterWrite(organizationId, [list.reload, ...reload]);
    notices.notify({
      id: `unarchive:${card.id}`,
      text: `${cardTitle(card)} de volta à carteira`,
      undo: { run: async () => { try { const back = await archiveCard?.({ card }); if (!archiveCard || back?.ok === false) throw new Error("undo failed"); } finally { afterWrite(organizationId, [list.reload, ...reload]); } } },
    });
    return { ok: true };
  }, [unarchiveCard, archiveCard, organizationId, list.reload, reload, notices]);
  const status = list.status === "ready" ? "ready" : list.status === "error" ? "error" : "loading";
  return <ArchivedCardsPanel organizationId={organizationId} cards={list.status === "ready" ? list.data ?? [] : []} status={status} onRetry={list.retry} today={today} isMobile={isMobile}
    onOpenCard={(card) => { close(); onOpenArchivedCard?.({ card }); }} onUnarchive={onUnarchive} onClose={close} />;
}

