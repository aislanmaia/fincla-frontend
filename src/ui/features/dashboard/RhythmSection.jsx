import React from "react";
import { Card } from "../../components/primitives";
import { CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { RhythmTooltipV4 } from "../moodV4";
import { T } from "../../tokens";
import { G, MONEY } from "../../typography";

/** Seção "ritmo": gasto acumulado vs. projeção linear. */
export function RhythmSection({ vm }) {
  const { money, fmtAbs, fmtK, dim, showTodayMarker, refLabel, progressSuffix, apiFailedNoSummary, isPeriodWithoutActivity, refetch, envelope, projectedExpenseByDay, rhythmSafe, day, timePct, spendPct, mood, periodBadge, isMobile, onNewTx } = vm;
  return (
    <Card style={{ padding: "20px 20px 14px", display: "flex", flexDirection: "column", minHeight: 0 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <div>
          <div style={{ ...G, fontSize: 14, fontWeight: 700, color: T.ink }}>Ritmo de Gastos</div>
          <div style={{ ...G, fontSize: 11, color: T.inkLight, marginTop: 2 }}>Real acumulado vs. projeção linear — {periodBadge}</div>
        </div>
        {!apiFailedNoSummary && !isPeriodWithoutActivity ? (
          <div style={{ display: "flex", gap: 12 }}>
            {[
              ["#9CA3AF", "Projeção"],
              [mood.bar, "Real"],
              ...(projectedExpenseByDay.size > 0 ? [["#7C3AED", "Comprometido"]] : []),
            ].map(([c, l]) => (
              <div key={l} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <div style={{ width: 14, height: 2, background: c, borderRadius: 1, transition: "background 0.18s" }} />
                <span style={{ ...G, fontSize: 11, color: T.inkLight }}>{l}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {apiFailedNoSummary ? (
        <>
          <div style={{ ...G, fontSize: 12, color: T.inkMid, marginBottom: 14, lineHeight: 1.55 }}>Não foi possível carregar o ritmo de gastos.</div>
          <button
            type="button"
            onClick={() => refetch()}
            style={{
              ...G,
              width: "100%",
              background: T.ink,
              color: "#fff",
              border: "none",
              borderRadius: 9,
              padding: "9px",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Tentar novamente
          </button>
        </>
      ) : isPeriodWithoutActivity ? (
        <>
          <div style={{ background: T.bg, borderRadius: 10, padding: "10px 10px 0", marginBottom: 12, position: "relative", overflow: "hidden", height: isMobile ? 120 : 150 }}>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: isMobile ? 80 : 110, filter: "blur(2px)", opacity: 0.15, pointerEvents: "none" }}>
              {[32, 54, 41, 72, 46, 63, 37, 85, 53, 67].map((h, i) => (
                <div key={i} style={{ flex: 1, borderRadius: "2px 2px 0 0", background: T.ink, height: `${h}%` }} />
              ))}
            </div>
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, padding: "0 12px" }}>
              <span style={{ fontSize: 14 }}>📊</span>
              <span style={{ ...G, fontSize: 11, fontWeight: 700, color: T.inkMid, textAlign: "center" }}>Desbloqueado com a primeira transação</span>
            </div>
          </div>
          <button type="button" onClick={onNewTx} style={{ ...G, width: "100%", background: T.redLight, color: T.red, border: "none", borderRadius: 9, padding: "9px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
            + Registrar primeira transação
          </button>
        </>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 8, background: mood.accentLight, borderRadius: 9, padding: "7px 13px", marginBottom: 12, transition: "background 0.18s" }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: mood.bar, transition: "background 0.18s", flexShrink: 0 }} />
            <span style={{ ...G, fontSize: 12, color: mood.kicker, fontWeight: 700, transition: "color 0.18s" }}>
              {spendPct <= timePct
                /* Dinheiro com as casas da moeda base (o formatador da base), não um inteiro arredondado. */
                ? `${fmtAbs((envelope * (timePct - spendPct)) / 100)} à frente do ritmo`
                : `${fmtAbs((envelope * (spendPct - timePct)) / 100)} acima do ritmo`}
            </span>
            <span style={{ ...G, fontSize: 11, color: T.inkMid, marginLeft: "auto" }}>
              {progressSuffix || `dia ${day}/${dim} · ${timePct}%`}
            </span>
          </div>

          <ResponsiveContainer width="100%" height={isMobile ? 150 : 190}>
            <ComposedChart data={rhythmSafe} margin={{ top: 4, right: 4, bottom: 0, left: -10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
              <XAxis dataKey="dia" tick={{ ...G, fontSize: 11, fill: T.inkLight }} tickLine={false} axisLine={false} tickFormatter={(v) => (v % 5 === 0 || v === 1 ? `${v}` : "")} />
              <YAxis tick={{ ...MONEY, fontSize: 11, fill: T.inkLight }} tickLine={false} axisLine={false} tickFormatter={fmtK} />
              <Tooltip content={<RhythmTooltipV4 currency={money.currency} />} />
              {showTodayMarker ? (
                <ReferenceLine
                  x={day}
                  stroke={mood.bar}
                  strokeDasharray="4 2"
                  strokeWidth={1.5}
                  label={{
                    value: refLabel,
                    position: "top",
                    fill: mood.bar,
                    fontSize: 11,
                    fontFamily: "Geist,sans-serif",
                  }}
                />
              ) : null}
              <Line type="monotone" dataKey="proj" stroke="#9CA3AF" strokeWidth={1.5} strokeDasharray="5 3" dot={false} />
              <Line type="monotone" dataKey="real" stroke={mood.bar} strokeWidth={2.5} dot={false} connectNulls={false} style={{ transition: "stroke 0.8s" }} />
              <Line type="stepAfter" dataKey="committed" stroke="#7C3AED" strokeWidth={2} strokeDasharray="4 3" dot={false} connectNulls={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </>
      )}
    </Card>
  );
}
