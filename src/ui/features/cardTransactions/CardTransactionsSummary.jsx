import { useState } from "react";

import { SkelBlock } from "../../components/Skeleton.jsx";
import { CARD_PAD, RADIUS, SIZE, SPACE, T, colorTone } from "../../tokens.js";
import { MONEY_SIZES, TYPE } from "../../typography.js";
import { SectionError } from "../dashboard/SectionError.jsx";

const DONUT = 104; // tokens-ok: EX.06 rosca 104×104
const STROKE = 6; // tokens-ok: EX.06 traço 6
const RADIUS_PX = (DONUT - STROKE) / 2;
const CIRCLE = 2 * Math.PI * RADIUS_PX;

function Donut({ rows }) {
  const total = rows.reduce((sum, row) => sum + (row.cents ?? 0), 0);
  let offset = 0;
  return (
    <svg role="img" aria-label="Distribuição das saídas por categoria" viewBox={`0 0 ${DONUT} ${DONUT}`} width={DONUT} height={DONUT} style={{ flex: "none" }}>
      <circle cx={DONUT / 2} cy={DONUT / 2} r={RADIUS_PX} fill="none" stroke={T.grayLight} strokeWidth={STROKE} />
      {total > 0 ? rows.filter((row) => (row.cents ?? 0) > 0).map((row) => {
        const length = (row.cents / total) * CIRCLE;
        const segment = <circle key={row.name} cx={DONUT / 2} cy={DONUT / 2} r={RADIUS_PX} fill="none" stroke={row.color ?? T.categoryNeutral} strokeWidth={STROKE} strokeDasharray={`${length} ${CIRCLE - length}`} strokeDashoffset={-offset} transform={`rotate(-90 ${DONUT / 2} ${DONUT / 2})`} opacity={row.state === "faded" ? 0.4 : 1} />;
        offset += length;
        return segment;
      }) : null}
    </svg>
  );
}

// tokens-ok: EX.08 a linha da legenda sangra 8 para os lados (margem 0 −8, fundo do hover)
const LEGEND_BLEED = { width: "calc(100% + 16px)", margin: "0 -8px" };
// tokens-ok: EX.08 o › tem 14 de corpo e 12 de largura
const CHEVRON = { fontSize: 14, width: 12 };

/** EX.08–EX.12: uma linha da legenda; botão `aria-pressed` que filtra (ou tira o filtro) da categoria. */
function LegendRow({ row, onToggle }) {
  const [hover, setHover] = useState(false);
  const chosen = row.state === "chosen";
  const faded = row.state === "faded";
  const noSpend = row.cents === 0;
  const nameStyle = chosen ? { ...TYPE.chipLabel, color: T.ink } : { ...TYPE.note, color: faded || noSpend ? T.inkGhost : T.ink, textDecoration: hover ? "underline" : "none" };
  return (
    <button type="button" aria-pressed={chosen} aria-label={`Filtrar por ${row.name}`} onClick={() => onToggle(row)} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      style={{ display: "flex", alignItems: "center", gap: SPACE[8], ...LEGEND_BLEED, minHeight: 30, padding: `0 ${SPACE[8]}px`, border: "none", borderRadius: RADIUS.option, boxSizing: "border-box", cursor: "pointer", textAlign: "left", ...TYPE.note, color: faded || noSpend ? T.inkGhost : T.ink, background: chosen ? colorTone(row.color, "tint") : hover ? T.grayLight : "transparent" }}>
      <span aria-hidden="true" style={{ width: SIZE.swatch, height: SIZE.swatch, borderRadius: RADIUS.swatch, flex: "none", background: row.color ?? T.categoryNeutral, opacity: faded ? 0.4 : noSpend ? 0.35 : 1 }} />
      <span style={{ ...nameStyle, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.name}</span>
      <span style={{ ...(noSpend ? TYPE.chipLabel : TYPE.stateTag), color: chosen ? T.ink : faded || noSpend ? T.inkGhost : T.ink, whiteSpace: "nowrap" }}>{row.valueText}</span>
      <span aria-hidden="true" style={{ ...CHEVRON, color: chosen ? colorTone(row.color, "strong") : T.inkFaint }}>{chosen ? "✕" : "›"}</span>
    </button>
  );
}

/**
 * EX.05–EX.12: "Resumo do recorte": rosca, o total (ou o recorte filtrado) e a legenda clicável. Os números vêm prontos de quem
 * chama (`header`, `rows`): a tela não soma moedas nem inventa valor. Estados (§5): esqueleto com a altura final; vazio
 * "Nenhum lançamento neste recorte."; erro "Não foi possível carregar o resumo." (a lista continua).
 * `header` = { label, value, of? }; `rows` = [{ name, color, cents, valueText, state: "default" | "chosen" | "faded" }].
 */
export function CardTransactionsSummary({ status, retry, header, rows, onToggleCategory }) {
  let body;
  if (status === "error") body = <SectionError text="Não foi possível carregar o resumo." onRetry={retry} />;
  else if (status !== "ready") body = <SkelBlock height={DONUT} />;
  else if (rows.length === 0 && !header?.count) body = <p style={{ ...TYPE.support, color: T.inkMid, margin: 0 }}>Nenhum lançamento neste recorte.</p>;
  else {
    body = (
      <div style={{ display: "flex", gap: SPACE[16], alignItems: "flex-start", minWidth: 0 }}>
        <Donut rows={rows} />
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: SPACE[14] }}>
          <div style={{ paddingBottom: SPACE[4] }}>
            <div style={{ ...TYPE.note, color: T.inkLight }}>{header.label}</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: SPACE[6], flexWrap: "wrap" }}>
              <span data-testid="recorte-total" style={{ ...MONEY_SIZES.kpiMobile, color: T.ink }}>{header.value}</span>
              {header.of ? <span style={{ ...TYPE.note, color: T.inkGhost }}>{header.of}</span> : null}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
            {rows.map((row) => <LegendRow key={row.name} row={row} onToggle={onToggleCategory} />)}
          </div>
        </div>
      </div>
    );
  }
  return (
    <section aria-label="Resumo do recorte" data-testid="recorte-summary" style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, padding: CARD_PAD.desktop, boxSizing: "border-box", minWidth: 0, display: "flex", flexDirection: "column", gap: SPACE[12] }}>
      <div>
        <h2 style={{ ...TYPE.cardTitle, color: T.ink, margin: 0 }}>Resumo do recorte</h2>
        <p style={{ ...TYPE.note, color: T.inkLight, margin: 0 }}>Todos os lançamentos que correspondem aos filtros</p>
      </div>
      {body}
    </section>
  );
}
