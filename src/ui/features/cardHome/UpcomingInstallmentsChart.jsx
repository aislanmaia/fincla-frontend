import React from "react";

import { SkelBlock, SkelText } from "../../components/Skeleton.jsx";
import { CARD_PAD, MOTION, RADIUS, SIZE, SPACE, T, TOUCH_TARGET } from "../../tokens";
import { MONEY_SIZES, TYPE } from "../../typography";
import { monthName } from "../cards/model/format.js";
import { installmentLabel } from "../cards/model/installments.js";
import { Panel, SectionError } from "./HubTile.jsx";

export const UPCOMING_FAILED = "Não foi possível carregar as parcelas.";
const FORECAST_OPACITY = 0.42; // tokens-ok: opacidade das barras futuras `OPACITY.forecast` (TI.62)
const CHART = SIZE.parcelChart;

/**
 * TI.65, N1/N3, T163: "Tênis Nike 1/2 · falta 1. Nenhuma parcela depois da fatura de janeiro." As compras são as parcelas da fatura aberta
 * (`by_invoice[open].installments`); com mais de 2: as duas primeiras + "e mais {N}". `lastMonth` = fatura da última barra.
 */
export function upcomingNote(byInvoice, lastInvoice) {
  const open = (byInvoice ?? []).find((e) => e.status === "open");
  const items = (open?.installments ?? []).filter((i) => (i.total_installments ?? 0) > 1);
  if (items.length === 0 || !lastInvoice) return null;
  const parts = items.slice(0, 2).map((i) => `${i.description} ${installmentLabel(i.installment_number, i.total_installments)}`);
  const more = items.length - 2;
  const head = more > 0 ? `${parts.join(", ")} e mais ${more}` : parts.join(", ");
  const sameYear = open?.invoice?.year === lastInvoice.year;
  const last = sameYear ? monthName(lastInvoice.month) : `${monthName(lastInvoice.month)}/${String(lastInvoice.year).slice(-2)}`;
  return `${head}. Nenhuma parcela depois da fatura de ${last}.`;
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
        style={{ position: "relative", width: `${CHART.barPct}%`, minWidth: isMobile ? TOUCH_TARGET / 2 : 0, height, padding: 0, border: "none", borderRadius: RADIUS.barTop, background: color, opacity: bar.isCurrent || active ? 1 : FORECAST_OPACITY, cursor: "pointer" }}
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
export function UpcomingInstallmentsChart({ state, chart, note, color, isMobile = false, onSeeInstallments, onSeeMore, onRetry }) {
  const [active, setActive] = React.useState(null);
  const title = <b style={{ ...(isMobile ? TYPE.sheetTitle : TYPE.cardTitle), color: T.ink }}>Parcelas que ainda vêm</b>;
  const link = <button type="button" onClick={onSeeInstallments} style={{ ...TYPE.link, minHeight: isMobile ? TOUCH_TARGET : undefined, padding: 0, border: "none", background: "transparent", color: T.blue, cursor: "pointer" }}>Ver parcelas</button>;
  const shell = { gap: SPACE[12], ...(isMobile ? { padding: CARD_PAD.mobile } : null) };
  const areaHeight = isMobile ? CHART.hMobile + CHART.top : CHART.h;
  const area = { height: areaHeight, paddingTop: CHART.top, boxSizing: "border-box", display: "flex", alignItems: "stretch", gap: SPACE[10] };

  let body;
  if (state === "loading") body = <><SkelText sample="Fatura de dezembro · atual R$ 764,07" style={{ ...TYPE.rowMeta }} /><SkelBlock height={areaHeight} /></>;
  else if (state === "error") body = <SectionError message={UPCOMING_FAILED} onRetry={onRetry} />;
  else if (!chart) body = <SkelBlock height={areaHeight} />;
  else if (chart.empty) body = <span style={{ ...TYPE.rowText, color: T.inkLight }}>{chart.emptyText}</span>;
  else {
    const [labelPart, valuePart] = (chart.currentLabel ?? "").split(" · atual ");
    body = (
      <>
        {chart.currentLabel ? (
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: SPACE[8] }}>
            <span style={{ display: "flex", alignItems: "baseline", gap: SPACE[8] }}>
              <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{labelPart} · atual</span>
              <b style={{ ...MONEY_SIZES.figure, color: T.ink }}>{valuePart}</b>
            </span>
            <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{isMobile ? "toque numa barra para ver o valor" : "passe o mouse numa barra para ver o valor"}</span>
          </div>
        ) : null}
        <div role="group" aria-label="Parcelas por fatura" style={area}>
          {chart.bars.map((bar, i) => <Bar key={`${bar.year}-${bar.month}`} bar={bar} color={color ?? T.categoryNeutral} index={i} isMobile={isMobile} active={active === i} onActivate={setActive} onDeactivate={() => setActive(null)} />)}
        </div>
        {chart.moreAfter ? <button type="button" onClick={onSeeMore} style={{ ...TYPE.rowMeta, padding: 0, border: "none", background: "transparent", color: T.blue, textAlign: "left", cursor: "pointer" }}>{chart.moreAfter}</button> : null}
        {note ? <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{note}</span> : null}
      </>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: isMobile ? SPACE[10] : 0 }}>
      {isMobile ? <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>{title}{link}</div> : null}
      <Panel data-block="upcoming" aria-label="Parcelas que ainda vêm" style={shell}>
        {isMobile ? null : <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>{title}{link}</div>}
        {body}
      </Panel>
    </div>
  );
}
