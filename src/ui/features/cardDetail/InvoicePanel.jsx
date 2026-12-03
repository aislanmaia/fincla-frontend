import { useRef, useState } from "react";
import { Pencil } from "lucide-react";

import { Btn } from "../../components/primitives.jsx";
import { SkelBlock, SkelText } from "../../components/Skeleton.jsx";
import { StatusPill } from "../../components/StatusPill.jsx";
import { CARD_PAD, RADIUS, SPACE, T } from "../../tokens.js";
import { MONEY_SIZES, TYPE } from "../../typography.js";
import { SectionError } from "../dashboard/SectionError.jsx";
import { CardContextMenu } from "../cards/ui/CardContextMenu.jsx";
import { ReconcileStatus } from "../cards/ui/ReconcileStatus.jsx";
import { addMonths, fmtCents, monthName, toCents } from "../cards/model/format.js";
import { invoiceDates } from "../cards/model/cardLabels.js";
import { invoiceActions } from "../cards/model/invoiceStatus.js";
import { categoryList, comparison, invoiceHeader, sixMonthAverage } from "../cards/model/invoiceMetrics.js";
import { CycleTimeline, cycleTimeline } from "./CycleTimeline.jsx";
import { LimitBar } from "./LimitBar.jsx";
import { MetricTile } from "./MetricTile.jsx";

const card = { background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, padding: CARD_PAD.main, display: "flex", flexDirection: "column", gap: SPACE[20], boxSizing: "border-box", minWidth: 0 };

/** Monta tudo o que o painel escreve a partir da fatura do fio; separado para ser testado sem tela. */
export function panelFacts({ card: cd, invoice, raw, today }) {
  const currency = invoice.currency ?? cd?.currency ?? null;
  const pace = raw?.spending_pace ? { cycleStart: raw.spending_pace.cycle_start, cycleEnd: raw.spending_pace.cycle_end } : null;
  const top = categoryList(raw?.category_breakdown)[0] ?? null;
  const header = invoiceHeader({
    year: invoice.year, month: invoice.month, cycle: pace ? { start: pace.cycleStart, end: pace.cycleEnd } : null, dueDate: invoice.dueDate,
    items: raw?.items ?? [], topCategory: top && top.totalCents != null ? { name: top.name, totalCents: top.totalCents } : null, currency,
  });
  const prev = addMonths({ year: invoice.year, month: invoice.month }, -1);
  const vsPrevious = comparison({ totalCents: invoice.totalCents, previousCents: toCents(raw?.previous_month_total), changePct: raw?.month_over_month_change, year: invoice.year, month: invoice.month, currency });
  const vsAverage = sixMonthAverage({ totalCents: invoice.totalCents, averageCents: toCents(raw?.six_month_average), count: raw?.six_month_average_invoices_count, currency });
  return { currency, pace, header, prevName: monthName(prev.month), vsPrevious, vsAverage, timeline: cycleTimeline({ invoice, pace, today }) };
}

/** Painel de uma fatura prevista (LF.08): o que já se sabe dela, sem ações. */
function ForecastPanel({ card: cd, entry, year, month }) {
  const { dueDate } = invoiceDates(cd, { year, month });
  return (
    <section data-testid="invoice-panel" data-kind="forecast" aria-label={`Fatura de ${monthName(month)} prevista`} style={card}>
      <h2 style={{ ...TYPE.cardTitle, color: T.ink, margin: 0 }}>{`Fatura de ${monthName(month)} · prevista · vence ${dueDate ? dueDate.slice(8, 10) + "/" + dueDate.slice(5, 7) : "—"}`}</h2>
      <span style={{ ...MONEY_SIZES.invoice, color: T.ink }}>{fmtCents(toCents(entry?.projected_total), cd.currency)}</span>
      <span style={{ ...TYPE.support, color: T.inkMid }}>{toCents(entry?.posted_amount) == null ? "" : `${fmtCents(toCents(entry.posted_amount), cd.currency)} já lançados`}</span>
    </section>
  );
}

export function PanelSkeleton() {
  return (
    <section data-testid="invoice-panel-skeleton" style={card}>
      <SkelText sample="Fatura de novembro · 31/10 a 30/11 · vence 07/12" style={TYPE.cardTitle} />
      <SkelText sample="R$ 1.638,25" style={MONEY_SIZES.invoice} />
      <SkelText sample="9 lançamentos · 2 parcelas e 7 compras do ciclo · maior categoria: Alimentação (R$ 509,15)" style={TYPE.support} />
      <SkelBlock height={40} />
    </section>
  );
}

export function PanelError({ forbidden, onRetry }) {
  return (
    <section data-testid="invoice-panel-error" style={card}>
      <SectionError text={forbidden ? "Você não tem acesso a esta fatura." : "Não foi possível carregar esta fatura."} onRetry={forbidden ? undefined : onRetry} />
    </section>
  );
}

export function PanelEmpty() {
  return <section data-testid="invoice-panel-empty" style={card}><p style={{ ...TYPE.support, color: T.inkMid, margin: 0 }}>Nenhum lançamento nesta fatura.</p></section>;
}

/**
 * FA.01–FA.17: o painel da fatura escolhida. Tudo o que decide ação (conferir, marcar como paga, desfazer) vem de `invoiceActions`
 * (N20/N65/N66) com o papel de `canReconcile`; o painel só desenha. `kind`: "real" · "forecast". Dinheiro ausente aparece "—".
 */
export function InvoicePanel({
  card: cd, invoice, raw, kind = "real", forecastEntry = null, year, month, lastReconciliation, today, canReconcile, archived = false, isMobile = false,
  limit, note, menuSections, onMenuItem, onReconcile, onSeeDifference, onMarkPaid, onOpenNote, pending = null,
}) {
  const menuAnchor = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  if (kind === "forecast") return <ForecastPanel card={cd} entry={forecastEntry} year={year} month={month} />;
  const facts = panelFacts({ card: cd, invoice, raw, today });
  const actions = invoiceActions({ invoice, today, role: canReconcile ? "owner" : "member", hasBulkImport: true, archived, lastReconciliation, surface: "inside", isMobile });
  const topLink = actions.conferir?.kind === "link";
  const paid = invoice.status === "paid";
  const month1 = menuSections?.[0] ? [menuSections[0]] : null;
  const reconcile = (
    <ReconcileStatus invoice={invoice} lastReconciliation={lastReconciliation} canReconcile={canReconcile} archived={archived} isMobile={false} today={today}
      onReconcile={onReconcile} onSeeDifference={onSeeDifference}
      pairedAction={actions.markPaid ? <Btn variant="dark" size="md" disabled={pending === "mark-paid"} onClick={onMarkPaid}>{pending === "mark-paid" ? "Marcando…" : "Marcar como paga"}</Btn> : null} />
  );
  const noteText = note.status === "ok" ? note.text?.trim() : "";
  return (
    <section data-testid="invoice-panel" data-kind="real" data-status={invoice.status} aria-label={`Fatura de ${monthName(month)}`} style={card}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: SPACE[16] }}>
        <div style={{ display: "flex", flexDirection: "column", gap: SPACE[4], flex: 1, minWidth: 0 }}>
          <h2 style={{ ...TYPE.cardTitle, color: T.ink, margin: 0 }}>{facts.header.title}</h2>
          <span data-testid="invoice-total" style={{ ...MONEY_SIZES.invoice, color: T.ink }}>{fmtCents(invoice.totalCents, facts.currency)}</span>
          <span style={{ ...TYPE.support, color: T.inkMid }}>{facts.header.summary}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: SPACE[8], flexShrink: 0 }}>
          {paid ? <StatusPill status="paid" label="Paga" /> : null}
          {!paid && actions.hint ? <span style={{ ...TYPE.support, color: T.inkMid }}>{actions.hint}</span> : null}
          {topLink ? reconcile : null}
          <Btn ref={menuAnchor} variant="secondary" size="md" aria-label={`Mais ações da fatura de ${monthName(month)}`} aria-haspopup="menu" aria-expanded={menuOpen} disabled={!month1} onClick={() => setMenuOpen(true)}><span aria-hidden="true">⋯</span></Btn>
          {menuOpen && month1 ? <CardContextMenu sections={month1} tabLabel="Faturas" anchorRef={menuAnchor} card={cd} onSelect={onMenuItem} onClose={() => setMenuOpen(false)} /> : null}
        </div>
      </div>
      {topLink ? null : reconcile}
      {paid ? (
        <div style={{ display: "flex", alignItems: "center", gap: SPACE[8] }}>
          <StatusPill status="paid" label="Paga" />
          <span style={{ ...TYPE.support, color: T.inkMid }}>{facts.timeline.paidLine}</span>
        </div>
      ) : <CycleTimeline model={facts.timeline} />}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: SPACE[16], paddingTop: SPACE[14], borderTop: `1px solid ${T.grayLight}` }}>
        <MetricTile testId="metric-previous" label={`Comparado a ${facts.prevName}`} value={facts.vsPrevious?.insideValue ?? "—"} tone={facts.vsPrevious?.direction === "up" ? "up" : facts.vsPrevious?.direction === "down" ? "down" : "neutral"} support={facts.vsPrevious?.insideMeta ?? null} />
        <MetricTile testId="metric-average" label="Comparado à média de 6 meses" value={facts.vsAverage?.value ?? "—"} tone={facts.vsAverage ? (facts.vsAverage.direction === "above" ? "up" : facts.vsAverage.direction === "below" ? "down" : "neutral") : "neutral"} support={facts.vsAverage?.meta ?? null} />
        <MetricTile testId="metric-limit" label={limit.label} compactValue={limit.state !== "ok"} dot={limit.dot} badge={limit.attention ? "Atenção" : null}
          value={limit.state === "ok" ? limit.percentText
            : limit.state === "sem-limite" ? <>{limit.line} · <button type="button" onClick={() => onMenuItem({ id: "limit" })} style={{ ...TYPE.link, color: T.blue, background: "none", border: "none", padding: 0, cursor: "pointer" }}>{limit.action}</button></>
              : limit.title}
          support={limit.state === "ok" ? limit.line : limit.state === "conferir" ? limit.detail?.text : null}>
          {limit.state === "ok" || limit.state === "conferir" ? <LimitBar segments={limit.segments} color={cd.color} tone={limit.barTone} /> : null}
          {limit.state === "conferir" ? (
            <span style={{ display: "flex", gap: SPACE[12], flexWrap: "wrap" }}>
              {limit.detail?.markPaidLabel ? <button type="button" onClick={() => onMenuItem({ id: "mark-paid-oldest" })} style={{ ...TYPE.link, color: T.blue, background: "none", border: "none", padding: 0, cursor: "pointer" }}>{limit.detail.markPaidLabel}</button> : null}
              <button type="button" onClick={() => onMenuItem({ id: "limit" })} style={{ ...TYPE.link, color: T.blue, background: "none", border: "none", padding: 0, cursor: "pointer" }}>{limit.detail.editLabel}</button>
            </span>
          ) : null}
        </MetricTile>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: SPACE[10], paddingTop: SPACE[10], borderTop: `1px solid ${T.grayLight}`, flexWrap: "wrap" }}>
        <Pencil size={14} aria-hidden="true" color={T.inkMid} />
        {note.status === "loading" ? <span style={{ ...TYPE.note, color: T.inkLight }}>Carregando anotação…</span>
          : note.status === "error" ? <span style={{ ...TYPE.note, color: T.inkLight }}>Não foi possível carregar a anotação.</span>
            : (<>
              <button type="button" onClick={onOpenNote} style={{ ...TYPE.link, color: T.blue, background: "none", border: "none", padding: 0, cursor: "pointer" }}>{noteText ? "Editar anotação" : "Adicionar anotação"}</button>
              <span style={{ ...TYPE.note, color: T.inkLight, overflowWrap: "anywhere" }}>{noteText || "um lembrete só seu sobre esta fatura"}</span>
            </>)}
      </div>
    </section>
  );
}
