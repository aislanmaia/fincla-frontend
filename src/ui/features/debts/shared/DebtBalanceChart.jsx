import React from "react";

import { BAR_TODAY_MARK, OPACITY, RADIUS, SIZE, SPACE, T } from "../../../tokens";
import { TYPE } from "../../../typography";
import { fmtAxisMoney, fmtAxisMonth, localDateOf } from "../model/debtFormat.js";

const VIEW_W = 1000;
const VIEW_H = 100;
const MIN_TICK_GAP = 0.12; // fração da largura: rótulos do eixo X mais perto que isso se sobrepõem

const dayOf = (value) => {
  const d = localDateOf(value);
  const m = d ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(d) : null;
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 864e5 : null;
};

const amountOf = (point) => {
  const raw = point?.principal ?? point?.value ?? null;
  const text = raw && typeof raw === "object" ? raw.amount : raw;
  if (text == null || text === "") return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
};

/** Teto “redondo” do eixo Y: 55.000 → 60.000; 284.418 → 300.000. */
export function niceCeiling(max) {
  if (!(max > 0)) return 0;
  const step = 10 ** Math.floor(Math.log10(max));
  return Math.ceil(max / step) * step;
}

const linePath = (pts) => {
  if (pts.length < 2) return null;
  return pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
};

const areaPath = (pts) => {
  const line = linePath(pts);
  if (!line) return null;
  return `M${pts[0].x.toFixed(2)},${VIEW_H} ${line.replace(/^M/, "L")} L${pts[pts.length - 1].x.toFixed(2)},${VIEW_H} Z`;
};

function Swatch({ color, forecast }) {
  return <span data-swatch data-color={color} aria-hidden="true" style={{ display: "inline-block", flex: "none", width: SIZE.swatchMd, height: SIZE.swatchMd, borderRadius: RADIUS.swatch, background: color, opacity: forecast ? OPACITY.forecast : 1 }} />;
}

const yFraction = (pts, targetT, top) => {
  if (!pts.length || targetT == null) return 0;
  let v = pts[0].v;
  if (targetT >= pts[pts.length - 1].t) v = pts[pts.length - 1].v;
  else if (targetT > pts[0].t) {
    for (let i = 1; i < pts.length; i++) {
      if (targetT <= pts[i].t) {
        const a = pts[i - 1], b = pts[i];
        const ratio = b.t === a.t ? 0 : (targetT - a.t) / (b.t - a.t);
        v = a.v + (b.v - a.v) * ratio;
        break;
      }
    }
  }
  return 1 - Math.max(v, 0) / top;
};

/**
 * Gráfico “Quanto falta do valor emprestado” (D11/D40; Resumo e Simular). Área sólida até `forecastFrom` e previsto
 * com `OPACITY.forecast` no Resumo (desktop), e linhas limpas no celular e no comparativo do Simular.
 * Quando `today.value` é informado e `today.date` vem antes do 1º vencimento futuro, ancora o gráfico hoje sem
 * inventar passado. Eixo Y arredondado para cima (“R$ 60 mil”, “R$ 30 mil”, “R$ 0”); eixo X “mmm/aa” com “hoje”
 * em negrito (11/700, minúsculas). Sem pontos suficientes: não desenha nada.
 */
export function DebtBalanceChart({
  series = [],
  height,
  isMobile = false,
  today = null,
  legend = null,
  currency = null,
  ariaLabel,
  variant = null,
  legendPosition = "bottom",
  footer = null,
}) {
  const todayT = today ? dayOf(today.date) : null;
  const todayVal = today?.value != null ? amountOf({ principal: today.value }) : null;
  const parsed = series
    .map((s) => {
      const pts = (s.points ?? [])
        .map((p) => ({ t: dayOf(p.date), v: amountOf(p), date: p.date }))
        .filter((p) => p.t != null && p.v != null);
      if (series.length === 1 && s.forecastFrom && todayT != null && todayVal != null && pts.length >= 1 && todayT < pts[0].t) {
        pts.unshift({ t: todayT, v: todayVal, date: today.date });
      }
      return { ...s, pts };
    })
    .filter((s) => s.pts.length >= 2);
  if (!parsed.length) return null;

  const lineMode = variant ? variant === "line" : (isMobile || parsed.length > 1);
  const h = height ?? (isMobile ? SIZE.debtChart.hMobile : SIZE.debtChart.h);
  const all = parsed.flatMap((s) => s.pts);
  const tMin = Math.min(...all.map((p) => p.t));
  const tMax = Math.max(...all.map((p) => p.t));
  const span = tMax - tMin || 1;
  const top = niceCeiling(Math.max(...all.map((p) => p.v))) || 1;
  const fx = (t) => ((t - tMin) / span) * VIEW_W;
  const fy = (v) => VIEW_H - (Math.max(v, 0) / top) * VIEW_H;
  const yCurrency = currency ?? series.flatMap((s) => s.points ?? []).map((p) => p?.principal?.currency).find(Boolean) ?? null;
  const yTicks = [top, top / 2, 0].map((v) => fmtAxisMoney(String(v), yCurrency));

  const todayFrac = todayT != null && todayT >= tMin && todayT <= tMax ? (todayT - tMin) / span : null;
  const todayYFrac = todayFrac != null ? yFraction(parsed[0].pts, todayT, top) : null;

  // Eixo X: começo, hoje, eventual término antecipado (Simular), meio e fim real (da série mais longa).
  const earliest = all.reduce((a, b) => (b.t < a.t ? b : a), all[0]);
  const latest = all.reduce((a, b) => (b.t > a.t ? b : a), all[0]);
  const longestPts = parsed.reduce((best, s) => (s.pts[s.pts.length - 1].t > best[best.length - 1].t ? s.pts : best), parsed[0].pts);
  const midT = ((todayT ?? tMin) + tMax) / 2;
  const mid = longestPts.reduce((best, p) => (Math.abs(p.t - midT) < Math.abs(best.t - midT) ? p : best), longestPts[0]);
  const earlyEnd = parsed.length > 1
    ? parsed.map((s) => s.pts[s.pts.length - 1]).find((end) => end.t < tMax && end.t > tMin)
    : null;
  const candidates = [
    { frac: 0, text: fmtAxisMonth(earliest.date) },
    ...(todayFrac != null ? [{ frac: todayFrac, text: "hoje", strong: true }] : []),
    ...(earlyEnd ? [{ frac: (earlyEnd.t - tMin) / span, text: fmtAxisMonth(earlyEnd.date), accent: true }] : []),
    { frac: (mid.t - tMin) / span, text: fmtAxisMonth(mid.date) },
    { frac: 1, text: fmtAxisMonth(latest.date) },
  ].sort((a, b) => a.frac - b.frac);
  const xTicks = [];
  for (const c of candidates) {
    const prev = xTicks[xTicks.length - 1];
    if (!prev || c.frac - prev.frac >= MIN_TICK_GAP) xTicks.push(c);
    else if (c.strong || (c.accent && !prev.strong)) xTicks[xTicks.length - 1] = c; // “hoje” (e término antecipado) vencem o vizinho
  }

  const legendItems = legend ?? parsed.map((s) => ({ label: s.label, color: s.color, value: s.value ?? null }));
  const hasValues = legendItems.some((item) => Boolean(item.value));
  const axisText = { ...TYPE.caption, color: T.inkGhost, whiteSpace: "nowrap" };

  // Desenha séries de trás para frente no comparativo de linhas para que a principal (`parsed[0]`) fique por cima.
  const drawSeries = lineMode && parsed.length > 1 ? [...parsed].reverse() : parsed;

  const legendEl = legendItems.length ? (
    <ul style={{ display: "flex", flexDirection: isMobile && hasValues ? "column" : "row", flexWrap: "wrap", gap: `${SPACE[6]}px ${SPACE[16]}px`, margin: 0, padding: 0, listStyle: "none" }}>
      {legendItems.map((item) => (
        <li
          key={item.label}
          data-testid="chart-legend-item"
          style={{
            ...TYPE.support,
            color: T.inkMid,
            display: "inline-flex",
            alignItems: "center",
            gap: SPACE[6],
            ...(hasValues && !isMobile ? { flex: "1 1 200px", minWidth: 0 } : null),
          }}
        >
          <Swatch color={item.color} forecast={item.forecast} />
          <span>{item.label}</span>
          {item.value ? <>{" "}<span style={{ ...TYPE.supportStrong, color: T.ink, marginLeft: "auto", whiteSpace: "nowrap" }}>{item.value}</span></> : null}
        </li>
      ))}
    </ul>
  ) : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[10] }}>
      {legendPosition === "top" ? legendEl : null}
      <div style={{ display: "flex", gap: SPACE[12] }}>
        <div aria-hidden="true" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", height: h, textAlign: "right" }}>
          {yTicks.map((t, i) => <span key={i} style={axisText}>{t}</span>)}
        </div>
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: SPACE[4] }}>
          <div role="img" aria-label={ariaLabel} data-chart-plot style={{ position: "relative", height: h, borderBottom: `1px solid ${T.border}` }}>
            <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true" style={{ display: "block", overflow: "visible" }}>
              <line x1={0} y1={0.5} x2={VIEW_W} y2={0.5} stroke={T.grayLight} strokeWidth={1} vectorEffect="non-scaling-stroke" />
              <line x1={0} y1={VIEW_H / 2} x2={VIEW_W} y2={VIEW_H / 2} stroke={T.grayLight} strokeWidth={1} vectorEffect="non-scaling-stroke" />
              {drawSeries.map((s, i) => {
                const pts = s.pts.map((p) => ({ x: fx(p.t), y: fy(p.v), t: p.t }));
                const cut = s.forecastFrom ? dayOf(s.forecastFrom) : null;
                const pastPts = cut == null ? pts : pts.filter((p) => p.t <= cut);
                const aheadRaw = cut == null ? [] : pts.filter((p) => p.t >= cut);
                const joint = pastPts[pastPts.length - 1];
                // O previsto começa onde o sólido termina (sem vão entre as duas curvas/áreas).
                const aheadPts = joint && aheadRaw.length && aheadRaw[0].t > joint.t ? [joint, ...aheadRaw] : aheadRaw;
                if (lineMode) {
                  const pastLine = linePath(pastPts);
                  const aheadLine = linePath(aheadPts);
                  const strokeW = parsed.length > 1 && s === parsed[1] ? 2 : 2.5;
                  return (
                    <g key={s.label ?? i}>
                      {pastLine ? <path data-part="past" d={pastLine} fill="none" stroke={s.color} strokeOpacity={1} strokeWidth={strokeW} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" /> : null}
                      {aheadLine ? <path data-part="forecast" d={aheadLine} fill="none" stroke={s.color} strokeOpacity={OPACITY.forecast} strokeWidth={strokeW} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" /> : null}
                    </g>
                  );
                }
                const past = areaPath(pastPts);
                const ahead = areaPath(aheadPts);
                return (
                  <g key={s.label ?? i}>
                    {past ? <path data-part="past" d={past} fill={s.color} fillOpacity={1} /> : null}
                    {ahead ? <path data-part="forecast" d={ahead} fill={s.color} fillOpacity={OPACITY.forecast} /> : null}
                  </g>
                );
              })}
            </svg>
            {lineMode && parsed.length > 1 ? parsed.map((s, i) => {
              const last = s.pts[s.pts.length - 1];
              const leftPct = ((last.t - tMin) / span) * 100;
              const topPct = (1 - Math.max(last.v, 0) / top) * 100;
              return (
                <span key={s.label ?? i} aria-hidden="true" style={{ position: "absolute", left: `${leftPct.toFixed(2)}%`, top: `${topPct.toFixed(2)}%`, width: SIZE.swatch, height: SIZE.swatch, borderRadius: RADIUS.pill, background: s.color, transform: "translate(-50%, -50%)", pointerEvents: "none" }} />
              );
            }) : null}
            {todayFrac != null ? (
              <>
                {!lineMode ? (
                  <span aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, left: `${(todayFrac * 100).toFixed(2)}%`, width: BAR_TODAY_MARK.width, background: T.ink }} />
                ) : null}
                {todayYFrac != null ? (
                  <span aria-hidden="true" style={{
                    position: "absolute",
                    left: `${(todayFrac * 100).toFixed(2)}%`,
                    top: `${(todayYFrac * 100).toFixed(2)}%`,
                    width: lineMode ? SIZE.swatch : SIZE.swatchMd,
                    height: lineMode ? SIZE.swatch : SIZE.swatchMd,
                    borderRadius: RADIUS.pill,
                    background: lineMode ? parsed[0].color : T.ink,
                    border: lineMode ? "none" : `2px solid ${T.surface}`,
                    boxSizing: "border-box",
                    transform: "translate(-50%, -50%)",
                    pointerEvents: "none",
                  }} />
                ) : null}
                {today.label && !footer ? (() => {
                  const cornerCrowd = todayFrac < 0.05 && (todayYFrac ?? 1) < 0.08;
                  return (
                    <span style={{
                      ...TYPE.bubble,
                      color: T.ink,
                      position: "absolute",
                      top: cornerCrowd
                        ? `${Math.max(6, (todayYFrac ?? 0) * 100 + 3).toFixed(2)}%`
                        : `${Math.min(82, Math.max(0, (todayYFrac ?? 0) * 100 - 8)).toFixed(2)}%`,
                      left: `${(todayFrac * 100).toFixed(2)}%`,
                      transform: cornerCrowd
                        ? "translateX(10px)"
                        : todayFrac > 0.6 ? "translateX(calc(-100% - 8px))" : "translateX(8px)",
                      whiteSpace: "nowrap",
                      pointerEvents: "none",
                    }}>
                      {today.label}
                    </span>
                  );
                })() : null}
              </>
            ) : null}
          </div>
          <div data-axis-x aria-hidden="true" style={{ position: "relative" }}>
            <span style={{ ...axisText, visibility: "hidden" }}>{"\u00a0"}</span>
            {xTicks.map((tick) => (
              <span
                key={`${tick.frac}-${tick.text}`}
                style={{
                  ...(tick.strong ? { ...TYPE.axisLabelActive, color: T.ink, whiteSpace: "nowrap" } : tick.accent ? { ...TYPE.captionStrong, color: T.blueDeep, whiteSpace: "nowrap" } : axisText),
                  position: "absolute",
                  top: 0,
                  left: `${(tick.frac * 100).toFixed(2)}%`,
                  transform: tick.frac === 0 ? "none" : tick.frac === 1 ? "translateX(-100%)" : "translateX(-50%)",
                }}
              >
                {tick.text}
              </span>
            ))}
          </div>
        </div>
      </div>
      {footer ?? (legendPosition === "bottom" ? legendEl : null)}
    </div>
  );
}
