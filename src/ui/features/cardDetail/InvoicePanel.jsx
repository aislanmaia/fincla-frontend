import { useRef, useState } from "react";
import { Pencil } from "lucide-react";

import { Btn } from "../../components/primitives.jsx";
import { SkelBlock, SkelText } from "../../components/Skeleton.jsx";
import { StatusPill } from "../../components/StatusPill.jsx";
import { BAR_H, CARD_PAD, RADIUS, SPACE, T, TOUCH_TARGET, colorTone } from "../../tokens.js";
import { MONEY_SIZES, TYPE } from "../../typography.js";
import { SectionError } from "../dashboard/SectionError.jsx";
import { CardContextMenu } from "../cards/ui/CardContextMenu.jsx";
import { ReconcileStatus } from "../cards/ui/ReconcileStatus.jsx";
import { addMonths, ddmm, fmtCents, monthName, toCents } from "../cards/model/format.js";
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
 * FC.01–FC.05 (celular): o card da fatura. Ciclo (FC.02), valor 36 (FC.03), barra do ciclo (FC.04) e a ação do momento (FC.05:
 * link, aviso + Conferir + Marcar como paga, conferida, paga). Tudo que decide ação vem de `invoiceActions` (o mesmo do computador).
 */
function MobileInvoiceCard({ cd, invoice, facts, actions, reconcile, paid }) {
  const cycleMarker = facts.timeline.markers?.find((m) => m.id === "cycle") ?? null;
  const closeMarker = facts.timeline.markers?.find((m) => m.id === "close") ?? null;
  const closeText = invoice.status === "open" ? `fecha ${closeMarker?.sub ?? ""}`.trim() : `fechou ${ddmm(invoice.closingDate)}`;
  const line = facts.pace ? `${ddmm(facts.pace.cycleStart)} a ${ddmm(facts.pace.cycleEnd)} · ${closeText} · vence ${ddmm(invoice.dueDate)}` : `${closeText} · vence ${ddmm(invoice.dueDate)}`;
  const showBar = invoice.status === "open" && cycleMarker?.sub;
  return (
    <section data-testid="invoice-panel" data-kind="real" data-status={invoice.status} data-layout="mobile" aria-label={`Fatura de ${monthName(invoice.month)}`}
      style={{ ...card, padding: CARD_PAD.mobile, gap: SPACE[6] }}>
      <span data-testid="invoice-cycle-line" style={{ ...TYPE.rowMeta, color: T.inkLight }}>{line}</span>
      {paid ? <span style={{ alignSelf: "flex-start" }}><StatusPill status="paid" label="Paga" /></span> : null}
      <span data-testid="invoice-total" style={{ ...MONEY_SIZES.display, color: T.ink }}>{fmtCents(invoice.totalCents, facts.currency)}</span>
      {showBar ? (
        <div style={{ display: "flex", flexDirection: "column", gap: SPACE[4] }}>
          <div aria-hidden="true" style={{ height: BAR_H.invoice, borderRadius: RADIUS.pill, background: colorTone(cd.color ?? T.categoryNeutral, "faint"), overflow: "hidden" }}>
            <div data-testid="cycle-fill" style={{ width: `${Math.min(100, cycleMarker.fill ?? 0)}%`, height: "100%", background: cd.color ?? T.categoryNeutral }} />
          </div>
          <span style={{ ...TYPE.caption, color: T.inkLight }}>{cycleMarker.sub.replace(/^hoje · /, "ciclo: ")}</span>
        </div>
      ) : null}
      {paid ? <span style={{ ...TYPE.support, color: T.inkMid }}>{facts.timeline.paidLine}</span> : null}
      {reconcile}
    </section>
  );
}

/** Uma das 3 métricas do painel (FA.12–FA.16): `previous`, `average` ou `limit`. O computador as põe em grade; o celular as abre em folhas (FC.14a/b). */
export function InvoiceMetric({ kind, facts, limit, card: cd, onMenuItem, mobile = false }) {
  const linkBtn = { ...TYPE.link, color: T.blue, background: "none", border: "none", padding: 0, cursor: "pointer", ...(mobile ? { minHeight: TOUCH_TARGET } : null) };
  if (kind === "previous") {
    return (
        <MetricTile testId="metric-previous" label={`Comparado a ${facts.prevName}`} value={facts.vsPrevious?.insideValue ?? "—"} tone={facts.vsPrevious?.direction === "up" ? "up" : facts.vsPrevious?.direction === "down" ? "down" : "neutral"} support={facts.vsPrevious?.insideMeta ?? null} />
    );
  }
  if (kind === "average") {
    return (
        <MetricTile testId="metric-average" label="Comparado à média de 6 meses" value={facts.vsAverage?.value ?? "—"} tone={facts.vsAverage ? (facts.vsAverage.direction === "above" ? "up" : facts.vsAverage.direction === "below" ? "down" : "neutral") : "neutral"} support={facts.vsAverage?.meta ?? null} />
    );
  }
  if (mobile && limit.figures) return <LimitSheetBody limit={limit} color={cd.color} onMenuItem={onMenuItem} linkBtn={linkBtn} />;
  return (
        <MetricTile testId="metric-limit" label={limit.label} compactValue={limit.state !== "ok"} dot={limit.dot} badge={limit.attention ? "Atenção" : null}
          value={limit.state === "ok" ? limit.percentText
            : limit.state === "sem-limite" ? <>{limit.line} · <button type="button" onClick={() => onMenuItem({ id: "limit" })} style={linkBtn}>{limit.action}</button></>
              : limit.title}
          support={limit.state === "ok" ? limit.line : limit.state === "conferir" ? limit.detail?.text : null}>
          {limit.state === "ok" || limit.state === "conferir" ? <LimitBar segments={limit.segments} color={cd.color} tone={limit.barTone} /> : null}
          {limit.state === "conferir" ? (
            <span style={{ display: "flex", gap: SPACE[12], flexWrap: "wrap" }}>
              {limit.detail?.markPaidLabel ? <button type="button" onClick={() => onMenuItem({ id: "mark-paid-oldest" })} style={linkBtn}>{limit.detail.markPaidLabel}</button> : null}
              <button type="button" onClick={() => onMenuItem({ id: "limit" })} style={linkBtn}>{limit.detail.editLabel}</button>
            </span>
          ) : null}
        </MetricTile>
  );
}

/** Linha "rótulo ······ valor" da folha do limite. */
function FigureRow({ row, strong = false }) {
  const amber = row.tone === "amber";
  return (
    <div data-figure={row.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: SPACE[12], minHeight: 32, borderTop: `1px solid ${T.grayLight}` }}>{/* tokens-ok: linha de 32 da tabela do limite (Owner 04/12) */}
      <span style={{ ...TYPE.support, color: amber ? T.amberInk : T.inkMid }}>{row.label}</span>
      <span style={{ ...(strong ? TYPE.rowName : TYPE.support), color: amber ? T.amberInk : T.ink, fontWeight: 600, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{row.value}</span>
    </div>
  );
}

/**
 * Folha "Limite usado agora" no celular (Owner 04/12): os números à vista — limite cadastrado, em uso, livre ou acima do limite — e,
 * quando a soma fecha, de onde vem o uso (faturas e parcelas). Estourado: a barra mostra a parte dentro do limite e o excesso em âmbar.
 */
function LimitSheetBody({ limit, color, onMenuItem, linkBtn }) {
  const over = limit.state === "conferir";
  return (
    <div data-testid="metric-limit" style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}>
      <span style={{ display: "flex", alignItems: "center", gap: SPACE[8] }}>
        {over ? <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 999, background: T.amber, flexShrink: 0 }} /> : null}{/* tokens-ok: ponto âmbar do "Limite: conferir" (TI.47) */}
        <span style={{ ...(over ? TYPE.rowName : MONEY_SIZES.metric), color: over ? T.amberInk : T.ink }}>{over ? limit.headline : `${limit.percentText} do limite em uso`}</span>
        {limit.attention ? <span style={{ ...TYPE.verdict, background: T.amberLight, color: T.amberInk, padding: "3px 10px", borderRadius: 999 }}>Atenção</span> : null}{/* tokens-ok: selo "Atenção" (FA.13) */}
      </span>
      <LimitBar segments={over ? limit.overSegments : limit.segments} color={color} tone={over ? "over" : limit.barTone} />
      <div style={{ display: "flex", flexDirection: "column", marginTop: SPACE[8] }}>
        {limit.figures.map((row) => <FigureRow key={row.id} row={row} strong={row.id === "excess" || row.id === "free"} />)}
      </div>
      {limit.parts ? (
        <div data-testid="limit-parts" style={{ display: "flex", flexDirection: "column", marginTop: SPACE[8] }}>
          <span style={{ ...TYPE.rowMeta, color: T.inkLight, marginBottom: SPACE[4] }}>De onde vem o uso</span>
          {limit.parts.map((row) => <FigureRow key={row.id} row={row} />)}
        </div>
      ) : null}
      {over ? <span style={{ ...TYPE.support, color: T.inkMid, marginTop: SPACE[4] }}>{limit.hint}</span> : null}
      <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
        {over && limit.detail?.markPaidLabel ? <button type="button" onClick={() => onMenuItem({ id: "mark-paid-oldest" })} style={linkBtn}>{limit.detail.markPaidLabel}</button> : null}
        <button type="button" onClick={() => onMenuItem({ id: "limit" })} style={linkBtn}>Editar limite</button>
      </span>
    </div>
  );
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
  if (isMobile) {
    const mobileReconcile = (
      <ReconcileStatus invoice={invoice} lastReconciliation={lastReconciliation} canReconcile={canReconcile} archived={archived} isMobile today={today}
        onReconcile={onReconcile} onSeeDifference={onSeeDifference}
        pairedAction={actions.markPaid ? <Btn variant="dark" size="lg" disabled={pending === "mark-paid"} onClick={onMarkPaid}>{pending === "mark-paid" ? "Marcando…" : "Marcar como paga"}</Btn> : null} />
    );
    return <MobileInvoiceCard cd={cd} invoice={invoice} facts={facts} actions={actions} reconcile={mobileReconcile} paid={paid} />;
  }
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
        <InvoiceMetric kind="previous" facts={facts} limit={limit} card={cd} onMenuItem={onMenuItem} />
        <InvoiceMetric kind="average" facts={facts} limit={limit} card={cd} onMenuItem={onMenuItem} />
        <InvoiceMetric kind="limit" facts={facts} limit={limit} card={cd} onMenuItem={onMenuItem} />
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
