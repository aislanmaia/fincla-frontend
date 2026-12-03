import { useState } from "react";

import { SkelBlock } from "../../components/Skeleton.jsx";
import { CARD_PAD, RADIUS, SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { SectionError } from "../dashboard/SectionError.jsx";
import { outflowsFootnote } from "./outflowsModel.js";
import { ddmm } from "../cards/model/format.js";
import { fitAxisLabels, textWidth } from "../cards/model/axisLabels.js";
import { useElementWidth } from "../cards/model/hooks/useElementWidth.js";

const BAR_MAX = 64; // tokens-ok: EX.13 barra máx. 64
const AREA = 180; // tokens-ok: EX.13 área 180
const AREA_WITH_CATEGORY = 190; // tokens-ok: EX.13 190 com categoria filtrada (cabe o "de R$…")
const IN_PROGRESS_H = 6; // tokens-ok: EX.17 semana em curso, 6 de altura

const AXIS_FONT = 12; // tokens-ok: maior corpo do rótulo (chipLabel 12/600), para a conta de largura ser conservadora
const COLUMN_GAP = SPACE[14];

function Bar({ bar, color, withCategory, shown, axis, roomForInProgress, onPick, onHot }) {
  const total = Math.max(bar.totalCents ? (bar.heightPct / 100) * BAR_MAX : 0, 0);
  const part = withCategory && bar.partCents != null ? (bar.partPct / 100) * BAR_MAX : 0;
  const base = bar.inProgress ? T.purpleBorder : color;
  const label = `Semana ${bar.rangeLabel}: ${bar.valueText}`;
  return (
    <button type="button" data-testid="week-bar" data-week={bar.key} aria-pressed={bar.chosen} aria-label={label} onClick={() => onPick(bar)} onMouseEnter={() => onHot(bar.key)} onMouseLeave={() => onHot(null)} onFocus={() => onHot(bar.key)} onBlur={() => onHot(null)}
      style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", gap: SPACE[4], height: "100%", padding: 0, background: "none", border: "none", cursor: "pointer", opacity: 1 }}>
      <span style={{ ...TYPE.chipLabel, color: bar.faded ? T.inkGhost : T.ink, visibility: shown ? "visible" : "hidden", textAlign: "center" }}>
        {bar.valueText}
        {bar.ofText ? <span style={{ ...TYPE.chartAxis, display: "block", color: T.inkGhost }}>{bar.ofText}</span> : null}
      </span>
      <span aria-hidden="true" style={{ width: "100%", height: bar.inProgress ? Math.max(IN_PROGRESS_H, total) : total, display: "flex", flexDirection: "column", justifyContent: "flex-end", opacity: bar.faded ? 0.3 : 1, outline: bar.chosen ? `2px solid ${T.ink}` : "none", outlineOffset: 2, borderRadius: RADIUS.barTop, overflow: "hidden" }}>
        {withCategory ? <span style={{ flex: 1, background: T.border }} /> : null}
        <span style={{ height: withCategory ? part : "100%", flex: withCategory ? "none" : 1, background: base }} />
      </span>
      <span style={{ ...(bar.chosen ? TYPE.captionStrong : TYPE.caption), color: bar.chosen ? T.ink : T.inkLight, whiteSpace: "nowrap" }}>
        {axis ?? "\u00a0"}
        {bar.inProgress ? <span style={{ ...TYPE.chipLabel, display: "block", color: T.inkGhost, visibility: roomForInProgress ? "visible" : "hidden" }}>em curso</span> : null}
      </span>
    </button>
  );
}

/**
 * EX.13–EX.18: "Saídas por semana". Cada barra é botão (`aria-pressed`): clicar filtra a lista pela semana, clicar de novo tira. Com
 * categoria clicada a barra mostra a parte dela na cor da categoria e o resto em `T.border`, com "de R$ {total da semana}".
 * O valor só aparece na barra escolhida ou sob o mouse (T45). `model` vem de `extratoWeekBars`; `parcelsText` = "R$ 764,07".
 * Some quando a lista cobre várias faturas (quem chama não monta o bloco).
 */
export function CardOutflowsChart({ status, retry, model, color, categoryColor, withCategory, parcelsText, onPickWeek }) {
  const [hot, setHot] = useState(null);
  const color_ = withCategory ? (categoryColor ?? T.categoryNeutral) : (color ?? T.categoryNeutral);
  const area = withCategory ? AREA_WITH_CATEGORY : AREA;
  // BUG-05: o rótulo que não cabe na coluna vira "dd/mm" e, se ainda não cabe, é rareado (escolhida e em curso ficam). O valor segue no aria-label.
  const [groupRef, width] = useElementWidth();
  const bars = model?.bars ?? [];
  const slot = width == null || bars.length === 0 ? null : (width - COLUMN_GAP * (bars.length - 1)) / bars.length;
  const axis = fitAxisLabels(bars.map((bar) => ({ full: bar.rangeLabel, short: ddmm(bar.start), keep: Boolean(bar.chosen || bar.inProgress) })), slot, AXIS_FONT);
  const roomForInProgress = slot == null || textWidth("em curso", AXIS_FONT) <= slot;
  let body;
  if (status === "error") body = <SectionError text="Não foi possível carregar o resumo." onRetry={retry} />;
  else if (status !== "ready" || !model) body = <SkelBlock height={area} />;
  else if (model.empty) body = <p style={{ ...TYPE.support, color: T.inkMid, margin: 0 }}>Nenhuma compra no ciclo.</p>;
  else {
    const chosen = model.bars.find((bar) => bar.chosen)?.key ?? null;
    body = (
      <div ref={groupRef} role="group" aria-label="Saídas por semana da fatura" style={{ display: "flex", alignItems: "flex-end", gap: SPACE[14], height: area, minWidth: 0 }}>
        {model.bars.map((bar, index) => <Bar key={bar.key} bar={bar} axis={axis[index]} roomForInProgress={roomForInProgress} color={color_} withCategory={withCategory} shown={chosen ? bar.chosen || hot === bar.key : hot === bar.key || (hot == null && bar.heightPct === 100)} onPick={onPickWeek} onHot={setHot} />)}
      </div>
    );
  }
  return (
    <section aria-label="Saídas por semana" data-testid="weeks-card" style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, padding: CARD_PAD.desktop, boxSizing: "border-box", minWidth: 0, display: "flex", flexDirection: "column", gap: SPACE[14] }}>
      <div>
        <h2 style={{ ...TYPE.cardTitle, color: T.ink, margin: 0 }}>Saídas por semana</h2>
        <p style={{ ...TYPE.note, color: T.inkLight, margin: 0 }}>Clique numa semana para filtrar a lista</p>
      </div>
      {body}
      <span style={{ ...TYPE.note, color: T.inkLight }}>{outflowsFootnote(parcelsText)}</span>
    </section>
  );
}
