import { useId, useLayoutEffect, useRef, useState } from "react";

import { RADIUS, SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { paceAxisLabels, textWidth } from "../cards/model/axisLabels.js";
import { addMonths, ddmm, daysBetween, fmtCents, monthName, toCents, capitalize } from "../cards/model/format.js";

const W = 706;
const H = 240;
const PAD = { left: 8, right: 150, top: 16, bottom: 28 };

/** Largura em px do elemento na tela (`null` = não medida, ex.: sem layout): quem usa trata como escala 1. */
function useBoxWidth(ref) {
  const [width, setWidth] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => { const w = el.getBoundingClientRect().width; setWidth(w > 0 ? w : null); };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

const cumulativeAt = (points, day) => {
  let found = null;
  for (const p of points ?? []) if (p.day <= day && (found == null || p.day >= found.day)) found = p;
  return found ? toCents(found.cumulative) : null;
};

const shiftPoints = (points, cents, keepLast) => {
  const lastDay = Math.max(...points.map((p) => p.day));
  return points.map((p) => {
    const c = toCents(p.cumulative);
    return c == null || (keepLast && p.day === lastDay) ? p : { ...p, cumulative: ((c + cents) / 100).toFixed(2) };
  });
};

/**
 * FA.19: as DUAS linhas na mesma base (as parcelas já garantidas desde o dia 1). A atual de uma fatura aberta vem sem as parcelas
 * (a API as data no dia do pagamento, depois de hoje); a anterior vem COMPLETA, com as parcelas dela no último ponto. Então a atual
 * soma as parcelas dela em todos os pontos e a anterior soma as dela em todos menos o último (que já as tem). Só alinha quando as
 * duas somas são conhecidas (`null` = não sei): do contrário devolve as séries cruas, que também são coerentes entre si.
 * `shifted` = o desenho começa nas parcelas. Fechada, sem série ou com a série já no fim do ciclo: cru.
 */
export function alignPace(pace, { installmentsCents, previousInstallmentsCents, closed }) {
  const current = pace?.current ?? [];
  const previous = pace?.previous?.points ?? [];
  if (closed || installmentsCents == null || installmentsCents < 0 || current.length === 0) return { pace, shifted: false };
  const cycleDays = daysBetween(pace.cycle_start, pace.cycle_end);
  if (cycleDays == null || Math.max(...current.map((p) => p.day)) >= cycleDays + 1) return { pace, shifted: false };
  if (previous.length > 0 && previousInstallmentsCents == null) return { pace, shifted: false };
  return {
    shifted: true,
    pace: { ...pace, current: shiftPoints(current, installmentsCents, false), previous: pace.previous ? { ...pace.previous, points: previous.length ? shiftPoints(previous, previousInstallmentsCents, true) : previous } : pace.previous },
  };
}

/**
 * FA.20: onde o gasto está agora contra o mesmo ponto do ciclo anterior. `day` = dia do ciclo de hoje (aberta) ou o último (fechada).
 * Sem ciclo anterior, sem ponto num dos dois lados ou sem o dia → `null` (a frase some; nunca "R$ 0,00 a mais").
 */
export function paceSummary({ pace, today, closed }) {
  const current = pace?.current ?? [];
  if (!current.length) return null;
  const lastDay = Math.max(...current.map((p) => p.day));
  const elapsed = daysBetween(pace.cycle_start, today);
  const day = closed || elapsed == null ? lastDay : Math.min(lastDay, Math.max(1, elapsed + 1));
  const nowCents = cumulativeAt(current, day);
  const prevPoints = pace.previous?.points ?? [];
  const prevCents = prevPoints.length ? cumulativeAt(prevPoints, day) : null;
  const delta = nowCents == null || prevCents == null ? null : nowCents - prevCents;
  return { day, nowCents, prevCents, deltaCents: delta };
}

/**
 * FA.19–FA.25: "Velocidade de gasto". Linha em degrau (o acumulado só sobe quando há compra). `monthLabel`/`prevLabel` = "Novembro" / "Outubro".
 * `installmentsCents` = parcelas já garantidas (o acumulado começa nelas); `averageCents` = média de 6 meses (rodapé, ausente = some).
 */
export function SpendingPace({ pace: wirePace, today, closed = false, year, month, currency, color, installmentsCents = null, previousInstallmentsCents = null, averageCents = null, compact = false }) {
  // As duas linhas na mesma base (alignPace) e o número sai das MESMAS séries que se desenham: a tela não contradiz o próprio número.
  const { pace, shifted } = alignPace(wirePace, { installmentsCents, previousInstallmentsCents, closed });
  const summary = paceSummary({ pace, today, closed });
  const current = pace?.current ?? [];
  const previous = pace?.previous?.points ?? [];
  const monthLabel = capitalize(monthName(month));
  const prevMonth = addMonths({ year, month }, -1).month;
  const prevLabel = capitalize(monthName(prevMonth));
  // O SVG encolhe junto com a caixa (viewBox de W unidades): o corpo dos rótulos do eixo é o do token na TELA, então vira px / escala em unidades do viewBox.
  const svgRef = useRef(null);
  const gradientId = useId();
  const boxWidth = useBoxWidth(svgRef);
  const scale = boxWidth ? boxWidth / W : 1;
  const axisType = compact ? TYPE.chartAxis : TYPE.rowMeta;
  const todayType = compact ? TYPE.chartAxisActive : TYPE.chipLabel;
  const axisUnits = axisType.fontSize / scale;
  const todayUnits = todayType.fontSize / scale;
  const padBottom = Math.max(PAD.bottom, Math.ceil(todayUnits + 10 / scale));
  const baseline = H - 4 / scale;
  const last = current.filter((p) => toCents(p.cumulative) != null).at(-1);
  const lastPrev = previous.filter((p) => toCents(p.cumulative) != null).at(-1);
  const days = Math.max(1, ...[...current, ...previous].map((p) => p.day));
  const x = (day) => PAD.left + ((day - 1) / Math.max(1, days - 1)) * (W - PAD.left - PAD.right);
  // Rótulos de valor no corpo do token na TELA (como o eixo). Sem medida (sem layout) ficam à direita do ponto, como no desenho original;
  // medido, o que não cabe à direita vai para cima (o maior valor) ou para baixo (o menor) do ponto, acabando nele: o dinheiro nunca é cortado.
  const measured = boxWidth != null;
  const valueUnits = TYPE.chipValue.fontSize / scale;
  const prevUnits = TYPE.note.fontSize / scale;
  const curText = last ? `${monthLabel} · ${fmtCents(toCents(last.cumulative), currency)}` : "";
  const prevText = lastPrev ? `${prevLabel} · ${fmtCents(toCents(lastPrev.cumulative), currency)}` : "";
  const lastX = last ? x(last.day) : 0;
  const prevX = lastPrev ? x(lastPrev.day) : 0;
  const curRight = !measured || lastX + 9 + textWidth(curText, valueUnits) <= W - 2;
  const prevRight = !measured || prevX + 9 + textWidth(prevText, prevUnits) <= W - 2;
  // Fora da direita: acaba no ponto; se não cabe à esquerda, começa em 2 (nunca sai do desenho).
  const placeAt = (px, text, units, right) => {
    if (right) return { x: px + 9, anchor: "start" };
    return px + 4 - textWidth(text, units) >= 2 ? { x: px + 4, anchor: "end" } : { x: 2, anchor: "start" };
  };
  const curPlace = placeAt(lastX, curText, valueUnits, curRight);
  const prevPlace = placeAt(prevX, prevText, prevUnits, prevRight);
  const curCents = last ? toCents(last.cumulative) : 0;
  const prevCents = lastPrev ? toCents(lastPrev.cumulative) : 0;
  const curAbove = !lastPrev || curCents >= prevCents;
  const padTop = Math.max(PAD.top, (!curRight && curAbove) || (!prevRight && !curAbove) ? Math.ceil((curAbove ? valueUnits : prevUnits) + 12 / scale) : 0);
  const cents = [...current, ...previous].map((p) => toCents(p.cumulative)).filter((c) => c != null);
  const max = Math.max(1, ...cents);
  const y = (c) => H - padBottom - (c / max) * (H - padTop - padBottom);
  const steps = (series) => series.filter((p) => toCents(p.cumulative) != null).map((p, i, list) => {
    const px = x(p.day);
    const py = y(toCents(p.cumulative));
    return i === 0 ? `M${px},${py}` : `H${px}V${py}`;
  }).join(" ");
  const knownCurrent = current.filter((p) => toCents(p.cumulative) != null);
  const areaPath = knownCurrent.length > 1 ? `${steps(current)}V${H - padBottom}H${x(knownCurrent[0].day)}Z` : null;
  const more = summary?.deltaCents;
  // BUG-05: "hoje · dd/mm" encosta no "dd/mm" do fim nos últimos dias do ciclo; o eixo decide a forma que não se sobrepõe.
  const showToday = !closed && Boolean(summary);
  const axis = current.length === 0 ? null : paceAxisLabels({
    startX: PAD.left, endX: W - PAD.right, todayX: showToday ? x(summary.day) : null, startText: ddmm(pace?.cycle_start), endText: ddmm(pace?.cycle_end),
    todayText: showToday ? `hoje · ${ddmm(today)}` : null, fontSize: Math.max(axisUnits, todayUnits), minX: 0,
  });
  return (
    <section data-testid="spending-pace" aria-label="Velocidade de gasto" style={{ display: "flex", flexDirection: "column", gap: SPACE[10], minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: SPACE[8], flexWrap: "wrap" }}>
        <h2 style={compact ? { ...TYPE.kpiLabelMobile, color: T.inkLight, margin: 0 } : { ...TYPE.cardTitle, color: T.ink, margin: 0 }}>Velocidade de gasto</h2>
        <span style={{ ...TYPE.note, color: T.inkLight }}>{`Acumulado por dia do ciclo${installmentsCents != null && (shifted || closed) ? ` · começa nos ${fmtCents(installmentsCents, currency)} de parcelas já garantidas` : ""}`}</span>
      </div>
      {more == null ? null : (
        <p style={{ ...TYPE.rowTextSheet, color: T.ink, margin: 0 }}>
          {more === 0 ? <>{`Até hoje, o mesmo gasto de ${prevLabel.toLowerCase()} no mesmo ponto do ciclo.`}</> : (
            <>Até hoje, <b style={{ fontWeight: 600, color: more > 0 ? T.redDeep : T.greenDeep }}>{`${fmtCents(Math.abs(more), currency)} a ${more > 0 ? "mais" : "menos"}`}</b>{/* tokens-ok: negrito do valor dentro da frase */}{` que ${prevLabel.toLowerCase()} no mesmo ponto do ciclo.`}</>
          )}
        </p>
      )}
      <div style={{ display: "flex", gap: SPACE[16], ...TYPE.note, color: T.inkMid }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: SPACE[6] }}><i aria-hidden="true" style={{ width: 14, height: 3, background: color ?? T.ink, display: "inline-block" }} />{`${monthLabel} (esta fatura)`}</span>{/* tokens-ok: traço da legenda do gráfico */}
        {previous.length ? <span style={{ display: "inline-flex", alignItems: "center", gap: SPACE[6] }}><i aria-hidden="true" style={{ width: 14, height: 2, background: T.borderHov, display: "inline-block" }} />{prevLabel}</span> : null}{/* tokens-ok: traço da legenda do gráfico */}
      </div>
      {current.length === 0 ? <p style={{ ...TYPE.support, color: T.inkMid, margin: 0 }}>O ciclo ainda não começou.</p> : (
        <svg ref={svgRef} role="img" aria-label="Gráfico de gasto acumulado por dia do ciclo" viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
          <line x1={PAD.left} y1={H - padBottom} x2={W - PAD.right} y2={H - padBottom} stroke={T.borderHov} />
          {previous.length > 1 ? <path d={steps(previous)} fill="none" stroke={T.borderHov} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" /> : null}
          {areaPath ? (<>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color ?? T.ink} stopOpacity="0.16" />
                <stop offset="100%" stopColor={color ?? T.ink} stopOpacity="0" />
              </linearGradient>
            </defs>
            <path data-testid="pace-area" d={areaPath} fill={`url(#${gradientId})`} stroke="none" />
          </>) : null}
          <path d={steps(current)} fill="none" stroke={color ?? T.ink} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
          {last ? (<>
            <circle cx={x(last.day)} cy={y(toCents(last.cumulative))} r="5" fill={color ?? T.ink} stroke={T.surface} strokeWidth="2" />
            <text data-testid="pace-label-current" x={curPlace.x} y={curRight ? y(curCents) + 4 / scale : curAbove ? y(curCents) - 9 / scale : Math.min(y(curCents) + valueUnits + 6 / scale, H - padBottom - 4 / scale)} textAnchor={curPlace.anchor} style={{ ...TYPE.chipValue, fontSize: `${valueUnits}px`, fill: T.ink }}>{curText}</text>
          </>) : null}
          {lastPrev ? <text data-testid="pace-label-previous" x={prevPlace.x} y={prevRight ? y(prevCents) + 4 / scale : curAbove ? Math.min(y(prevCents) + prevUnits + 6 / scale, H - padBottom - 4 / scale) : y(prevCents) - 9 / scale} textAnchor={prevPlace.anchor} style={{ ...TYPE.note, fontSize: `${prevUnits}px`, fill: T.inkLight }}>{prevText}</text> : null}
          {axis?.start === false ? null : <text data-testid="pace-start" x={PAD.left} y={baseline} style={{ ...axisType, fontSize: `${axisUnits}px`, fill: T.inkGhost }}>{ddmm(pace.cycle_start)}</text>}
          {axis?.today ? <text data-testid="pace-today" x={x(summary.day)} y={baseline} textAnchor={axis.today.anchor} style={{ ...todayType, fontSize: `${todayUnits}px`, fill: T.ink }}>{axis.today.text}</text> : null}
          {axis?.end ? <text data-testid="pace-end" x={W - PAD.right} y={baseline} textAnchor="end" style={{ ...axisType, fontSize: `${axisUnits}px`, fill: T.inkGhost }}>{ddmm(pace.cycle_end)}</text> : null}
        </svg>
      )}
      {averageCents == null ? null : <span style={{ ...TYPE.note, color: T.inkLight }}>{`Média de 6 meses: ${fmtCents(averageCents, currency)}`}</span>}
    </section>
  );
}

export const PACE_CARD = { radius: RADIUS.card };
