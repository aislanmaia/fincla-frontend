import React from "react";

import { SkelBlock, SkelText } from "../../components/Skeleton.jsx";
import { MOTION, RADIUS, SIZE, SPACE, T, TOUCH_TARGET } from "../../tokens";
import { MONEY_SIZES, TYPE } from "../../typography";
import { ABSENT, monthName } from "../cards/model/format.js";
import { installmentLabel } from "../cards/model/installments.js";
import { Panel, SectionError } from "./HubTile.jsx";

export const UPCOMING_FAILED = "Não foi possível carregar as parcelas.";
const FORECAST_OPACITY = 0.42; // tokens-ok: opacidade das barras futuras `OPACITY.forecast` (TI.62)
const CHART = SIZE.parcelChart;

/**
 * TI.65, N1/N3, T163: "Tênis Nike 1/2 · falta 1. Nenhuma parcela depois da fatura de janeiro." As compras são as parcelas da fatura aberta
 * (`by_invoice[open].installments`); com mais de 2: as duas primeiras + "e mais {N}". `lastMonth` = fatura da última barra.
 */
export function upcomingNoteParts(byInvoice, lastInvoice) {
  const open = (byInvoice ?? []).find((e) => e.status === "open");
  const items = (open?.installments ?? []).filter((i) => (i.total_installments ?? 0) > 1);
  if (items.length === 0 || !lastInvoice) return null;
  const parts = items.slice(0, 2).map((i) => `${i.description} ${installmentLabel(i.installment_number, i.total_installments)}`);
  const more = items.length - 2;
  const head = more > 0 ? `${parts.join(", ")} e mais ${more}` : parts.join(", ");
  const sameYear = open?.invoice?.year === lastInvoice.year;
  const last = sameYear ? monthName(lastInvoice.month) : `${monthName(lastInvoice.month)}/${String(lastInvoice.year).slice(-2)}`;
  // Uma compra só: "{compra} · parcela 1/2 · falta 1" (celular); várias: só a linha "Termina na fatura de …".
  const single = items.length === 1 ? `${items[0].description} · parcela ${installmentLabel(items[0].installment_number, items[0].total_installments)}` : null;
  return { head, last, single };
}

export function upcomingNote(byInvoice, lastInvoice) {
  const p = upcomingNoteParts(byInvoice, lastInvoice);
  return p ? `${p.head}. Nenhuma parcela depois da fatura de ${p.last}.` : null;
}

function Bar({ bar, color, index, isMobile, active, onActivate, onDeactivate }) {
  const height = (bar.heightPct / 100) * (isMobile ? CHART.hMobile : CHART.barMax);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: SPACE[4], flex: 1, minWidth: 0, height: "100%" }}>
      <button
        type="button"
        data-bar-month={`${bar.year}-${bar.month}`}
        aria-label={`${bar.label}: ${bar.valueText}`}
        onMouseEnter={() => onActivate(index)}
        onMouseLeave={onDeactivate}
        onFocus={() => onActivate(index)}
        onBlur={onDeactivate}
        onClick={() => onActivate(index)}
        style={{ position: "relative", width: `${CHART.barPct}%`, minWidth: isMobile ? TOUCH_TARGET / 2 : 0, maxWidth: isMobile ? undefined : CHART.barWMax, height, padding: 0, border: "none", borderRadius: RADIUS.barTop, background: color, opacity: bar.isCurrent || active ? 1 : FORECAST_OPACITY, cursor: "pointer" }}
      >
        {active ? (
          <span role="status" style={{ ...TYPE.bubble, position: "absolute", bottom: "100%", left: "50%", transform: "translateX(-50%)", marginBottom: SPACE[4], padding: "3px 8px", borderRadius: RADIUS.option, background: T.ink, color: T.surface, whiteSpace: "nowrap", transition: `opacity ${MOTION.duration.d120}ms linear` }}> {/* tokens-ok: balão pad 3 8 (TI.64) */}
            {bar.valueText}
          </span>
        ) : null}
      </button>
      <span style={{ ...(bar.isCurrent ? TYPE.axisLabelActive : TYPE.axisLabel), color: T.inkMid }}>{bar.label}</span>
    </div>
  );
}

/**
 * "Parcelas que ainda vêm" (TI.58–TI.66; N26): uma barra por FATURA (mês do fechamento) da aberta em diante, na cor do cartão; a atual
 * em opacidade 1 e as futuras mais claras (nunca listra). O valor aparece num balão ao passar o mouse, focar ou tocar na barra.
 * `state`: `loading`, `error` ("Não foi possível carregar as parcelas." + "Tentar de novo", T146), `ready` com `chart` de `upcomingBars`
 * (`null` = não se sabe: nunca "sem parcelas"; `empty` = "Nenhuma compra parcelada neste cartão.").
 */
export function UpcomingInstallmentsChart({ state, chart, note, noteParts = null, color, isMobile = false, onSeeInstallments, onSeeMore, onRetry }) {
  const [active, setActive] = React.useState(null);
  const title = <b style={{ ...(isMobile ? TYPE.sheetTitle : TYPE.cardTitle), color: T.ink }}>Parcelas que ainda vêm</b>;
  const link = (
    <button type="button" onClick={onSeeInstallments} style={{ ...TYPE.link, display: "inline-flex", alignItems: "center", gap: SPACE[4], minHeight: isMobile ? TOUCH_TARGET : undefined, padding: 0, border: "none", background: "transparent", color: T.blue, textDecoration: "none", cursor: "pointer" }}>
      Ver parcelas{isMobile ? <span aria-hidden="true">›</span> : null}
    </button>
  );
  const shell = { gap: isMobile ? SPACE[10] : SPACE[12], ...(isMobile ? { padding: `${SPACE[4]}px ${SPACE[16]}px ${SPACE[14]}px` } : null) };
  const areaHeight = isMobile ? CHART.hMobile + CHART.top : CHART.h;
  const area = { height: areaHeight, paddingTop: CHART.top, boxSizing: "border-box", display: "flex", alignItems: "stretch", gap: SPACE[10] };
  const lastBar = chart?.bars?.[chart.bars.length - 1] ?? null;
  const firstYear = chart?.bars?.[0]?.year ?? null;
  // Celular: o último mês leva o ano quando é de outro ano ("jan/27").
  const labelOf = (bar) => (isMobile && bar === lastBar && firstYear != null && bar.year !== firstYear ? { ...bar, label: `${bar.label}/${String(bar.year).slice(-2)}` } : bar);

  let body;
  if (state === "loading") body = <><SkelText sample="Fatura de dezembro · atual R$ 764,07" style={{ ...TYPE.rowMeta }} /><SkelBlock height={areaHeight} /></>;
  else if (state === "error") body = <SectionError message={UPCOMING_FAILED} onRetry={onRetry} />;
  else if (!chart) body = <SkelBlock height={areaHeight} />;
  else if (chart.empty) body = <span style={{ ...TYPE.rowText, color: T.inkLight }}>{chart.emptyText}</span>;
  else if (isMobile) {
    const numbers = [
      { id: "now", label: `Nesta fatura${chart.current ? ` (${monthName(chart.current.month)})` : ""}`, value: chart.current?.text ?? ABSENT },
      { id: "total", label: "Até a última parcela", value: chart.totalText ?? ABSENT },
    ];
    body = (
      <>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: SPACE[12] }}>
          {numbers.map((n) => (
            <div key={n.id} data-number={n.id} style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
              <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{n.label}</span>
              <b style={{ ...MONEY_SIZES.kpi, color: T.ink }}>{n.value}</b>
            </div>
          ))}
        </div>
        <div role="group" aria-label="Parcelas por fatura" style={area}>
          {chart.bars.map((bar, i) => <Bar key={`${bar.year}-${bar.month}`} bar={labelOf(bar)} color={color ?? T.categoryNeutral} index={i} isMobile active={active === i} onActivate={setActive} onDeactivate={() => setActive(null)} />)}
        </div>
        <span style={{ ...TYPE.rowMeta, color: T.inkGhost, textAlign: "center" }}>Toque numa barra para ver o valor</span>
        {chart.moreAfter ? <button type="button" onClick={onSeeMore} style={{ ...TYPE.rowMeta, padding: 0, border: "none", background: "transparent", color: T.blue, textAlign: "left", cursor: "pointer" }}>{chart.moreAfter}</button> : null}
        {noteParts ? (
          <div data-testid="upcoming-footer" style={{ borderTop: `1px solid ${T.grayLight}`, paddingTop: SPACE[10], display: "flex", flexDirection: "column", gap: SPACE[4] }}>
            <span style={{ ...TYPE.support, color: T.inkMid }}>Termina na <b style={{ fontWeight: 600, color: T.ink }}>{/* tokens-ok: destaque 600 da nota (prancha 04/12) */}fatura de {noteParts.last}</b></span>
            {noteParts.single ? <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{noteParts.single}</span> : null}
          </div>
        ) : null}
      </>
    );
  } else {
    const [labelPart, valuePart] = (chart.currentLabel ?? "").split(" · atual ");
    body = (
      <>
        {chart.currentLabel ? (
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: SPACE[8] }}>
            <span style={{ display: "flex", alignItems: "baseline", gap: SPACE[8] }}>
              <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{labelPart} · atual</span>
              <b style={{ ...MONEY_SIZES.figure, color: T.ink }}>{valuePart}</b>
            </span>
            <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>passe o mouse numa barra para ver o valor</span>
          </div>
        ) : null}
        <div role="group" aria-label="Parcelas por fatura" style={area}>
          {chart.bars.map((bar, i) => <Bar key={`${bar.year}-${bar.month}`} bar={bar} color={color ?? T.categoryNeutral} index={i} isMobile={false} active={active === i} onActivate={setActive} onDeactivate={() => setActive(null)} />)}
        </div>
        {chart.moreAfter ? <button type="button" onClick={onSeeMore} style={{ ...TYPE.rowMeta, padding: 0, border: "none", background: "transparent", color: T.blue, textAlign: "left", cursor: "pointer" }}>{chart.moreAfter}</button> : null}
        {note ? <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{note}</span> : null}
      </>
    );
  }
  const header = <div style={{ display: "flex", justifyContent: "space-between", alignItems: isMobile ? "center" : "baseline", minHeight: isMobile ? TOUCH_TARGET : undefined }}>{title}{link}</div>;
  return (
    <Panel data-block="upcoming" aria-label="Parcelas que ainda vêm" style={shell}>
      {header}
      {body}
    </Panel>
  );
}
