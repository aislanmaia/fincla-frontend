import { useMemo, useState } from "react";
import { useNavigate, useParams } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { T, TOUCH_TARGET } from "../tokens";
import { G } from "../typography";
import { FC } from "../routing/searchContract.js";
import { Btn, Card } from "../components/primitives";
import { shouldUseRealData } from "../dataMode.js";
import { cardLedgerLink, invoiceDashboardPath, isValidInvoiceParams } from "../routing/invoiceRoute.js";
import { StatusBadge } from "../features/cardHub/InvoiceCard.jsx";
import { InvoiceCarousel } from "../features/cardHub/InvoiceCarousel.jsx";
import { invoiceKey, parseInvoiceKey } from "../features/cardHub/hubInvoices.js";
import { ExportPanel } from "../features/export/ExportPanel.jsx";
import { invoiceExportNames } from "../features/export/invoiceExport.js";
import { useExportSummary } from "../features/export/useExportSummary.js";
import { CategoryBreakdown } from "../features/invoiceDashboard/CategoryBreakdown.jsx";
import { Headline, InvoiceDetailBody } from "../features/invoiceDashboard/InvoiceDetailBody.jsx";
import { InvoiceNavigator } from "../features/invoiceDashboard/InvoiceNavigator.jsx";
import { MobileInvoiceItem } from "../features/invoiceDashboard/MobileInvoiceItem.jsx";
import { AverageComparison, InvoiceMetrics } from "../features/invoiceDashboard/SpendingPace.jsx";
import { NotesDialog } from "../features/cardHub/NotesDialog.jsx";
import { useInvoiceNote } from "../features/invoiceDashboard/useInvoiceNote.js";
import { useHasMobileChrome, useMobileMenu, useMobileTop } from "../layouts/mobileChrome.js";
import { cardTitleLabel } from "../routing/cardNav.js";
import { INVOICE_STATUS } from "../features/cardHub/hubInvoices.js";
import { InvoiceChanges } from "../features/invoiceDashboard/InvoiceChanges.jsx";
import { ForecastInstallments, RecentItems } from "../features/invoiceDashboard/RecentItems.jsx";
import { InvoiceBudgetContext, InvoiceSummaryTiles, useInvoiceBudgetContext } from "../features/invoiceDashboard/InvoiceBottomSections.jsx";
import { useInvoiceDashboardData } from "../features/invoiceDashboard/useInvoiceDashboardData.js";

const CAROUSEL_ITEM_WIDTH = 330;

function Notice({ children, tone = "neutral", role = "status" }) {
  const palette = tone === "warn"
    ? { bg: T.amberLight, fg: T.inkMid, bd: T.amberBorder }
    : { bg: T.grayLight, fg: T.inkMid, bd: T.border };
  return (
    <div role={role} style={{ ...G, fontSize: 12, lineHeight: 1.5, color: palette.fg, background: palette.bg, border: `1px solid ${palette.bd}`, borderRadius: 10, padding: "10px 12px" }}>
      {children}
    </div>
  );
}

function BackLink({ onClick, children = "Cartões" }) {
  return (
    <button type="button" onClick={onClick} data-testid="back-to-cards"
      style={{ ...G, display: "inline-flex", alignItems: "center", gap: 4, background: "none", border: "none", padding: 0, fontSize: 12, fontWeight: 600, color: T.blue, cursor: "pointer" }}>
      <ArrowLeft size={13} /> {children}
    </button>
  );
}

function cardLabel(card) {
  const name = card.description?.trim();
  return name ? `${card.brand} •${card.last4} · ${name}` : `${card.brand} •${card.last4}`;
}

export function InvoiceDashboardPage({ isMobile = false, organizationId = null, dataMode = "live", transactionsRefreshToken = 0, onReconcileInvoice = null }) {
  const navigate = useNavigate();
  const params = useParams({ strict: false });
  const valid = isValidInvoiceParams(params);
  const year = Number(params.year);
  const month = Number(params.month);
  const cardId = params.cardId;

  const data = useInvoiceDashboardData({
    organizationId,
    cardId,
    year,
    month,
    enabled: valid && shouldUseRealData(organizationId, dataMode),
    refreshToken: transactionsRefreshToken,
  });
  const { card, invoices, detail, detailState, now } = data;
  const noteApi = useInvoiceNote({ card, organizationId, year, month });

  const goBack = () => navigate({ to: "/cards", search: { [FC.VIEW]: "new", [FC.HUB_CARD]: cardId } });
  const selectedKey = invoiceKey(year, month);
  const selectInvoice = (key) => {
    const ref = parseInvoiceKey(key);
    if (!ref || key === selectedKey) return;
    navigate({ to: invoiceDashboardPath(cardId, ref.year, ref.month), replace: true });
  };

  const currency = card?.currency || undefined;
  const invoice = invoices.find((i) => i.key === selectedKey) ?? null;
  const budget = useInvoiceBudgetContext(organizationId, (detailState === "ok" || detailState === "empty") && invoice?.status === "open", now, transactionsRefreshToken);
  const pad = isMobile ? 16 : 28;
  // Celular com o topo nativo: "‹ Cartões" é do topo e "Conciliar fatura" vai para o "⋯" (final-topo-celular 3).
  const nativeTop = useHasMobileChrome() && isMobile;
  useMobileTop(nativeTop && card ? { title: cardTitleLabel(card), back: { label: "Cartões", run: goBack } } : null);
  useMobileMenu(nativeTop && onReconcileInvoice ? [{ key: "reconcile-invoice", label: "Conciliar fatura", onRun: () => onReconcileInvoice(cardId) }] : null);

  // "Exportar" abre o painel compartilhado com o recorte desta fatura (cartão + fatura, #525), para qualquer fatura
  // com lançamentos: o arquivo e os totais saem do servidor (`invoice_id`), não do navegador.
  const [exportOpen, setExportOpen] = useState(false);
  const exportInvoiceId = detail?.invoice_id ?? null;
  const exportParams = card && exportInvoiceId != null
    ? { organization_id: organizationId, credit_card_id: card.id, invoice_id: [exportInvoiceId] }
    : null;
  const exportSummary = useExportSummary(exportOpen ? exportParams : null);
  const openExport = () => { if (exportParams) setExportOpen(true); };

  const detailProps = useMemo(() => ({
    state: detailState,
    detail,
    futureRow: data.futureRow,
    card,
    now,
    mutation: data.mutation,
    refreshFailed: data.refreshFailed,
    onMarkPaid: data.markPaid,
    onUnmarkPaid: data.unmarkPaid,
    onExport: exportInvoiceId != null ? openExport : null,
    onRetry: data.retryDetail,
    note: noteApi.note,
    onEditNote: noteApi.openEditor,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [noteApi.note, noteApi.openEditor, detailState, detail, data.futureRow, card, now, data.mutation, data.refreshFailed, data.markPaid, data.unmarkPaid, data.retryDetail, selectedKey, exportInvoiceId]);

  if (!valid) {
    return <div style={{ padding: pad, display: "flex", flexDirection: "column", gap: 12 }}><BackLink onClick={goBack} /><Notice tone="warn" role="alert">Fatura inválida.</Notice></div>;
  }
  if (!shouldUseRealData(organizationId, dataMode)) {
    return <div style={{ padding: pad, display: "flex", flexDirection: "column", gap: 12 }}><BackLink onClick={goBack} /><Notice>O dashboard da fatura precisa de uma organização com dados reais.</Notice></div>;
  }
  if (data.isLoading) {
    return <div style={{ padding: pad }}><Notice>Carregando fatura…</Notice></div>;
  }
  if (data.loadFailed || data.cardNotFound) {
    const message = data.forbidden || data.cardNotFound
      ? "Cartão não encontrado ou sem acesso."
      : "Não foi possível carregar este cartão.";
    return (
      <div style={{ padding: pad, display: "flex", flexDirection: "column", gap: 12 }} data-testid="invoice-dashboard-error">
        <BackLink onClick={goBack}>Voltar para os cartões</BackLink>
        <Notice tone="warn" role="alert">{message}</Notice>
      </div>
    );
  }

  const degraded = data.auxReady && (data.historyFailed || data.futureFailed);
  const breadcrumb = (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      {nativeTop ? null : <><BackLink onClick={goBack} /><span style={{ ...G, fontSize: 12, color: T.inkLight }}>·</span></>}
      <span data-testid="card-name-label" style={{ ...G, fontSize: 12, color: T.inkMid }}>{cardLabel(card)}</span>
      {/* Conciliar fatura (fincla-api#555): envia o PDF do banco e confere a fatura. Só o dono. */}
      {onReconcileInvoice && !nativeTop ? (
        <>
          <span style={{ flex: 1 }} />
          <Btn variant="outGray" small onClick={() => onReconcileInvoice(cardId)} style={isMobile ? { minHeight: TOUCH_TARGET } : undefined}>Conciliar fatura</Btn>
        </>
      ) : null}
    </div>
  );

  // Abre os Lançamentos já filtrados (fatura desta tela, ou a anterior para o que "saiu"); extras: categoria, busca, tipo.
  const openLedger = ({ previous = false, ...extra } = {}) => {
    const prior = /^(\d{4})-(\d{2})$/.exec(detail?.changes?.previous_month ?? "");
    const ref = previous ? (prior ? { year: Number(prior[1]), month: Number(prior[2]) } : { year: month === 1 ? year - 1 : year, month: month === 1 ? 12 : month - 1 }) : { year, month };
    navigate(cardLedgerLink(cardId, { invoice: ref, ...extra }));
  };
  const showBreakdown = detailState === "ok" && detail;
  const emptyOpenBudget = detailState === "empty" && invoice?.status === "open"
    ? <InvoiceBudgetContext detail={null} invoice={invoice} budget={budget} currency={currency} isMobile={isMobile} now={now} />
    : null;
  const lower = (
    <>
      {detailState === "forecast" && <ForecastInstallments installments={data.futureRow?.top_installments} currency={currency} isMobile={isMobile} />}
    </>
  );
  const analysis = showBreakdown && <>
    {invoice?.status === "open" && <InvoiceMetrics detail={detail} currency={currency} isMobile={isMobile} />}
    <RecentItems items={detail.items} totalCount={detail.items_count} currency={currency} isMobile={isMobile} onViewAll={() => openLedger()} />
    <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1.2fr", gap: 16, minWidth: 0 }}>
      <CategoryBreakdown breakdown={detail.category_breakdown} total={invoice?.total} currency={currency} isMobile={isMobile} />
      <AverageComparison detail={detail} currency={currency} />
    </div>
    <InvoiceBudgetContext detail={detail} invoice={invoice} budget={budget} currency={currency} isMobile={isMobile} now={now} />
    <InvoiceChanges changes={detail.changes} currency={currency} isMobile={isMobile} invoiceOpen={invoice?.status === INVOICE_STATUS.OPEN} onOpenLedger={openLedger} />
    <InvoiceSummaryTiles detail={detail} currency={currency} isMobile={isMobile} note={noteApi.note} onEditNote={noteApi.openEditor}
      onFilter={(kind) => openLedger({ kind })} />
  </>;

  return (
    <div style={{ padding: pad, display: "flex", flexDirection: "column", gap: isMobile ? 14 : 16, minWidth: 0 }}>
      {breadcrumb}
      {degraded && <Notice tone="warn">Algumas informações das faturas não puderam ser carregadas. Os dados do seletor podem estar incompletos.</Notice>}

      {isMobile ? (
        <>
          <InvoiceCarousel
            invoices={invoices}
            cardId={card.id}
            currency={currency}
            selectedKey={selectedKey}
            onSelect={selectInvoice}
            onNavigate={() => {}}
            isMobile
            now={now}
            itemWidth={CAROUSEL_ITEM_WIDTH}
            renderItem={({ invoice: item, selected, width }) => (
              <MobileInvoiceItem key={item.key} invoice={item} selected={selected} width={width}
                onSelect={selectInvoice} currency={currency} detailProps={detailProps} />
            )}
          />
          {analysis}
          {emptyOpenBudget}
          {lower}
        </>
      ) : invoice && (
        <>
           <Card data-testid={`invoice-card-${invoice.key}`} data-status={invoice.status} data-selected="true" aria-label="Fatura selecionada"
             style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <InvoiceNavigator invoices={invoices} selectedKey={selectedKey} onSelect={selectInvoice} currency={currency} />
                <StatusBadge status={invoice.status} overdue={invoice.overdue} />
              </div>
              <Headline invoice={invoice} detail={detail} state={detailState} futureRow={data.futureRow} currency={currency} />
            </div>
            <InvoiceDetailBody invoice={invoice} currency={currency} {...detailProps} />
           </Card>
          {analysis}
          {emptyOpenBudget}
          {lower}
        </>
      )}
      {exportOpen && exportParams && (() => {
        const names = invoiceExportNames(card, year, month);
        return <ExportPanel title={names.title} filePrefix={names.filePrefix} filtersText={[names.invoiceLine]} filterParams={exportParams} count={detail?.items_count} summary={exportSummary.data} summaryError={exportSummary.error} onClose={() => setExportOpen(false)} />;
      })()}
      {noteApi.open && <NotesDialog title="Anotação da fatura" label="Anotação da fatura" initialNotes={noteApi.note.text ?? ""} isMobile={isMobile} onSave={noteApi.save} onClose={noteApi.closeEditor} />}
    </div>
  );
}
