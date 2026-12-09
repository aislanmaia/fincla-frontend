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

const areaPath = (pts) => {
  if (pts.length < 2) return null;
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  return `M${pts[0].x.toFixed(2)},${VIEW_H} ${line.replace(/^M/, "L")} L${pts[pts.length - 1].x.toFixed(2)},${VIEW_H} Z`;
};

function Swatch({ color, forecast }) {
  return <span data-swatch data-color={color} aria-hidden="true" style={{ display: "inline-block", width: SIZE.swatchMd, height: SIZE.swatchMd, borderRadius: RADIUS.swatch, background: color, opacity: forecast ? OPACITY.forecast : 1 }} />;
}

/**
 * Gráfico “Quanto falta do valor emprestado” (D11; Resumo e Simular). Área sólida até `forecastFrom` e previsto na mesma
 * cor com `OPACITY.forecast` (sem hachura). `series` = `[{ label, color, points: [{date, principal|value}], forecastFrom?, value? }]`
 * (os pontos são o `balance_series` do BE). Eixo Y arredondado para cima (“R$ 60 mil”, “R$ 30 mil”, “R$ 0”); eixo X “mmm/aa”
 * com “hoje” em negrito (`TYPE.axisLabelActive`, minúsculas como na prancha); `today` = `{ date, label }` desenha a marca
 * (`TYPE.bubble` 12/600, minúsculas). Legenda cor · nome · valor (das séries, ou `legend`
 * explícita, ex.: “já passou” / “previsto pelo contrato”). Sem pontos: não desenha nada.
 */
export function DebtBalanceChart({ series = [], height, isMobile = false, today = null, legend = null, currency = null, ariaLabel }) {
  const parsed = series
    .map((s) => ({ ...s, pts: (s.points ?? []).map((p) => ({ t: dayOf(p.date), v: amountOf(p), date: p.date })).filter((p) => p.t != null && p.v != null) }))
    .filter((s) => s.pts.length >= 2);
  if (!parsed.length) return null;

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

  const todayT = today ? dayOf(today.date) : null;
  const todayFrac = todayT != null && todayT >= tMin && todayT <= tMax ? (todayT - tMin) / span : null;

  // Eixo X: começo, hoje, o ponto mais perto do meio entre hoje e o fim, e o fim; rótulos que se sobrepõem saem.
  const ref = parsed[0].pts;
  const midT = ((todayT ?? tMin) + tMax) / 2;
  const mid = ref.reduce((best, p) => (Math.abs(p.t - midT) < Math.abs(best.t - midT) ? p : best), ref[0]);
  const candidates = [
    { frac: 0, text: fmtAxisMonth(ref[0].date) },
    ...(todayFrac != null ? [{ frac: todayFrac, text: "hoje", strong: true }] : []),
    { frac: (mid.t - tMin) / span, text: fmtAxisMonth(mid.date) },
    { frac: 1, text: fmtAxisMonth(ref[ref.length - 1].date) },
  ].sort((a, b) => a.frac - b.frac);
  const xTicks = [];
  for (const c of candidates) {
    const prev = xTicks[xTicks.length - 1];
    if (!prev || c.frac - prev.frac >= MIN_TICK_GAP) xTicks.push(c);
    else if (c.strong) xTicks[xTicks.length - 1] = c; // “hoje” vence o vizinho
  }

  const legendItems = legend ?? parsed.map((s) => ({ label: s.label, color: s.color, value: s.value ?? null }));
  const axisText = { ...TYPE.caption, color: T.inkGhost, whiteSpace: "nowrap" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[10] }}>
      <div style={{ display: "flex", gap: SPACE[8] }}>
        <div aria-hidden="true" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", height: h, textAlign: "right" }}>
          {yTicks.map((t, i) => <span key={i} style={axisText}>{t}</span>)}
        </div>
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: SPACE[4] }}>
          <div role="img" aria-label={ariaLabel} data-chart-plot style={{ position: "relative", height: h, borderBottom: `1px solid ${T.border}` }}>
            <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true" style={{ display: "block" }}>
              {parsed.map((s, i) => {
                const pts = s.pts.map((p) => ({ x: fx(p.t), y: fy(p.v), t: p.t }));
                const cut = s.forecastFrom ? dayOf(s.forecastFrom) : null;
                const pastPts = cut == null ? pts : pts.filter((p) => p.t <= cut);
                const aheadRaw = cut == null ? [] : pts.filter((p) => p.t >= cut);
                const joint = pastPts[pastPts.length - 1];
                // O previsto começa onde o sólido termina (sem vão entre as duas áreas).
                const aheadPts = joint && aheadRaw.length && aheadRaw[0].t > joint.t ? [joint, ...aheadRaw] : aheadRaw;
                const past = areaPath(pastPts);
                const ahead = areaPath(aheadPts);
                return (
                  <g key={i}>
                    {past ? <path data-part="past" d={past} fill={s.color} fillOpacity={1} /> : null}
                    {ahead ? <path data-part="forecast" d={ahead} fill={s.color} fillOpacity={OPACITY.forecast} /> : null}
                  </g>
                );
              })}
            </svg>
            {todayFrac != null ? (
              <>
                <span aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, left: `${(todayFrac * 100).toFixed(2)}%`, width: BAR_TODAY_MARK.width, background: T.ink }} />
                {today.label ? (
                  <span style={{ ...TYPE.bubble, color: T.ink, position: "absolute", top: 0, left: `${(todayFrac * 100).toFixed(2)}%`, transform: todayFrac > 0.6 ? "translateX(calc(-100% - 6px))" : "translateX(6px)", whiteSpace: "nowrap" }}>
                    {today.label}
                  </span>
                ) : null}
              </>
            ) : null}
          </div>
          <div data-axis-x aria-hidden="true" style={{ position: "relative" }}>
            <span style={{ ...axisText, visibility: "hidden" }}>{" "}</span>
            {xTicks.map((tick) => (
              <span
                key={`${tick.frac}-${tick.text}`}
                style={{
                  ...(tick.strong ? { ...TYPE.axisLabelActive, color: T.ink, whiteSpace: "nowrap" } : axisText),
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
      {legendItems.length ? (
        <ul style={{ display: "flex", flexWrap: "wrap", gap: `${SPACE[4]}px ${SPACE[16]}px`, margin: 0, padding: 0, listStyle: "none" }}>
          {legendItems.map((item) => (
            <li key={item.label} data-testid="chart-legend-item" style={{ ...TYPE.support, color: T.inkMid, display: "inline-flex", alignItems: "center", gap: SPACE[6] }}>
              <Swatch color={item.color} forecast={item.forecast} />
              <span>{item.label}</span>
              {item.value ? <>{" "}<span style={{ ...TYPE.supportStrong, color: T.ink }}>{item.value}</span></> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
