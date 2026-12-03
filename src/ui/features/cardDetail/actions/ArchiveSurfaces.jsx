import { useCallback, useEffect, useMemo } from "react";

import { useCards } from "../../cards/model/hooks/useCards.js";
import { useInvoiceHistory } from "../../cards/model/hooks/useInvoiceHistory.js";
import { compareInvoice } from "../../cards/model/format.js";
import { invoiceSituation } from "../../cards/model/invoiceStatus.js";
import { ArchiveCardDialog } from "../../cardHome/archive/ArchiveCardDialog.jsx";
import { ArchivedCardsPanel } from "../../cardHome/archive/ArchivedCardsPanel.jsx";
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

/**
 * "Arquivar o cartão": o host lê as contagens (`cardArchive.loadCounts`, null na falha = frase sem números) e a fatura pendente (histórico do
 * cartão); a escrita, o aviso com Desfazer e as recargas são do `useCardArchive`, que o host monta uma vez.
 */
export function ArchiveSurface({ card }) {
  const { organizationId, isMobile, today, cardArchive, close } = useCardActions();
  const history = useInvoiceHistory({ organizationId, card, months: 24, today });
  const pendingInvoice = useMemo(() => (history.status === "ready" ? pendingInvoiceOf(history.invoices, today) : null), [history.status, history.invoices, today]);
  const loadCounts = useCallback(() => cardArchive.loadCounts(card).then((result) => result.counts), [cardArchive.loadCounts, card]); // eslint-disable-line react-hooks/exhaustive-deps
  const onConfirm = useCallback(() => cardArchive.archive(card), [cardArchive.archive, card]); // eslint-disable-line react-hooks/exhaustive-deps
  return <ArchiveCardDialog card={card} loadCounts={loadCounts} pendingInvoice={pendingInvoice} isMobile={isMobile} onConfirm={onConfirm} onClose={close} />;
}

/** "Cartões arquivados": a lista vem de `GET /credit-cards?include_archived=true`; desarquivar é do `useCardArchive`. */
export function ArchivedSurface() {
  const { organizationId, isMobile, today, cardArchive, archivedReload, onOpenArchivedCard, close } = useCardActions();
  const list = useCards({ organizationId, includeArchived: true });
  const { reload } = list;
  // O Desfazer do aviso (arquivar de novo) também atualiza a gaveta enquanto ela está aberta.
  useEffect(() => { archivedReload.current = reload; return () => { archivedReload.current = null; }; }, [archivedReload, reload]);
  const status = list.status === "ready" ? "ready" : list.status === "error" ? "error" : "loading";
  return <ArchivedCardsPanel organizationId={organizationId} cards={status === "ready" ? list.archived : []} status={status} onRetry={list.retry} today={today} isMobile={isMobile}
    onOpenCard={(card) => { close(); onOpenArchivedCard?.({ card }); }} onUnarchive={(card) => cardArchive.unarchive(card)} onClose={close} />;
}
