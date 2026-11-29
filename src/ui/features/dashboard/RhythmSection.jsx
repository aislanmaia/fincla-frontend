import React, { useLayoutEffect, useRef, useState } from "react";
import { Card } from "../../components/primitives";
import { SkelBlock, SkelPhase } from "../../components/Skeleton.jsx";
import { SectionError } from "./SectionError.jsx";
import { useSkeletonGate } from "./useSkeletonGate.js";
import { useSectionHeight } from "./useSectionHeight.jsx";
import { CartesianGrid, ComposedChart, Line, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import { RhythmTooltipV4 } from "../moodV4";
import { T } from "../../tokens";
import { UNKNOWN_MONEY } from "../../money/useBaseCurrencyMoney.js";
import { G, MONEY } from "../../typography";
import { CHART, DOT_R, expectedByIncome, fmtAxisBR, planRhythmChart, planXTicks } from "./rhythmChartLayout.js";
import { ConversionReceipt, SideBySide } from "./MoneyBits.jsx";
import { fmtAbs as fmtAbsIn } from "../../formatters.js";
import { daysInclusive, parseLocalYmd } from "./dashboardDateRange.js";
import { touchHeight } from "./touchTarget.js";
import { roundWhole } from "./wholeMoney.js";

/** Cor da linha/bolinha e do balão (mais escuro, para o texto branco) por tom do ritmo. */
const TONE_COLORS = {
  green: { line: T.green, balloon: T.greenDeep },
  amber: { line: T.amber, balloon: T.amberDeep },
  red: { line: T.red, balloon: T.redDeep },
};
/** Sem renda não há o que comparar: nenhuma cor de veredito inventada. */
const NEUTRAL_TONE = { line: T.inkMid, balloon: T.inkMid };
const DEFAULT_WIDTH = 600;

/** Largura do contêiner (sem ResizeObserver, p.ex. jsdom, vale o padrão). */
function useElementWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => {
      const w = Math.round(el.clientWidth);
      if (w > 0) setWidth(w);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

const WHOLE_NUMBER = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
/** "R$ 2.464": o valor arredondado para o real, na moeda da base (espaço comum, como `fmtAbs`). */
const wholeMoney = (symbol, v) => `${symbol} ${WHOLE_NUMBER.format(roundWhole(v))}`;

const fmtDot = (n) => Math.round(n * 10) / 10;

/** Camada de rótulos: bolinhas, balão do gasto (com seta) e etiqueta do previsto. Só desenha o plano. */
function RhythmLabels({ plan, width, height, tone, spentText, expectedText }) {
  const { spent, expected } = plan;
  if (!spent) return null;
  const { box: sb, arrow } = spent;
  const arrowPath = (() => {
    const t = arrow.tip;
    const b = arrow.base;
    if (arrow.side === "left") return `M${t.x},${t.y} L${b.x + 1},${b.y - 5} L${b.x + 1},${b.y + 5} Z`;
    if (arrow.side === "right") return `M${t.x},${t.y} L${b.x - 1},${b.y - 5} L${b.x - 1},${b.y + 5} Z`;
    return `M${t.x},${t.y} L${b.x - 5},${b.y} L${b.x + 5},${b.y} Z`;
  })();
  return (
    <svg width={width} height={height} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }} aria-hidden="true">
      {expected ? (
        <>
          <circle cx={fmtDot(expected.dot.x)} cy={fmtDot(expected.dot.y)} r={DOT_R - 1} fill="#fff" stroke="#9CA3AF" strokeWidth={1.5} data-testid="rhythm-dot-expected" />
          <g data-testid="rhythm-label-expected" data-placement={expected.placement} data-x={fmtDot(expected.box.x)} data-y={fmtDot(expected.box.y)}>
            <rect x={expected.box.x} y={expected.box.y} width={expected.box.w} height={expected.box.h} rx={expected.box.h / 2} fill={T.bg} stroke={T.border} />
            <text x={expected.box.x + expected.box.w / 2} y={expected.box.y + expected.box.h / 2 + 3.5} textAnchor="middle" style={{ ...MONEY, fontSize: 11, fontWeight: 600 }} fill={T.inkMid}>{expectedText}</text>
          </g>
        </>
      ) : null}
      <circle cx={fmtDot(spent.dot.x)} cy={fmtDot(spent.dot.y)} r={DOT_R - 0.5} fill={tone.line} stroke="#fff" strokeWidth={1.5} data-testid="rhythm-dot-spent" />
      <g data-testid="rhythm-label-spent" data-placement={spent.placement} data-x={fmtDot(sb.x)} data-y={fmtDot(sb.y)} data-fill={tone.balloon}>
        <rect x={sb.x} y={sb.y} width={sb.w} height={sb.h} rx={sb.h / 2} fill={tone.balloon} />
        <path d={arrowPath} fill={tone.balloon} />
        <text x={sb.x + sb.w / 2} y={sb.y + sb.h / 2 + 4} textAnchor="middle" style={{ ...MONEY, fontSize: 11, fontWeight: 700 }} fill="#fff">{spentText}</text>
      </g>
    </svg>
  );
}

/** Gráfico: duas linhas (gasto cheio, previsto tracejado) e os rótulos planejados em `rhythmChartLayout`. */
function RhythmChart({ vm, tone, expectedSeries }) {
  const { money, fmtAbs, rhythmSafe, day, showTodayMarker, refLabel, isMobile } = vm;
  // A série já é o gasto LÍQUIDO até hoje (estorno no dia dele, parcela futura fora): `buildRhythmChart`.
  const [ref, width] = useElementWidth();
  const height = isMobile ? 170 : 210;
  const N = rhythmSafe.length;
  const spentSeries = rhythmSafe.map((p) => (p.real == null || p.dia > day ? null : p.real));
  const idx = Math.min(Math.max(day, 1), N) - 1;
  const spentV = spentSeries[idx];
  const expectedV = expectedSeries[idx];
  // Rótulos em reais inteiros, como na prancha ("Gasto R$ 512"); o centavo fica no card e no aria-label.
  // Sem a moeda base (falhou) não há símbolo: travessão, nunca um balão vazio.
  const spentText = spentV == null ? "" : `Gasto ${money.symbol ? wholeMoney(money.symbol, spentV) : UNKNOWN_MONEY}`;
  const expectedText = expectedV == null ? "" : `Previsto ${money.symbol ? wholeMoney(money.symbol, expectedV) : UNKNOWN_MONEY}`;
  const plan = planRhythmChart({ width, height, day: idx + 1, spentSeries, expectedSeries, spentText, expectedText });
  const data = rhythmSafe.map((p, i) => ({ dia: p.dia, dayLabel: p.dayLabel, real: spentSeries[i], proj: expectedSeries[i] }));
  const todayIsNow = showTodayMarker && refLabel === "Hoje";
  const todayTick = idx + 1;
  // 1, meio, hoje e fim; o que encostaria no "hoje" cede lugar a ele.
  const plotWidth = width - plan.margins.left - plan.margins.right - CHART.yAxisWidth;
  const xTicks = planXTicks({ count: N, today: todayTick, todayIsNow, pxPerDay: plotWidth / Math.max(N - 1, 1) });
  const verdict = expectedV == null
    ? "sem renda cadastrada para prever"
    : spentV < expectedV ? "abaixo do previsto" : spentV > expectedV ? "acima do previsto" : "no previsto";
  const label = spentV == null ? "Gráfico de ritmo de gastos" : `Gasto de ${fmtAbs(spentV)} até o dia ${todayTick}${expectedV == null ? "" : `, ${verdict} (${fmtAbs(expectedV)})`}`;
  return (
    <div ref={ref} style={{ position: "relative", width: "100%", height }} data-testid="rhythm-chart" data-tone={tone.name} role="img" aria-label={expectedV == null ? `${label}; ${verdict}` : label}>
      <ComposedChart width={width} height={height} data={data} margin={{ top: plan.margins.top, right: plan.margins.right, bottom: 0, left: plan.margins.left }}>
        <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
        <XAxis dataKey="dia" type="number" domain={[1, Math.max(N, 2)]} ticks={xTicks} interval={0} height={CHART.xAxisHeight} tick={{ ...G, fontSize: 11, fill: T.inkLight }} tickLine={false} axisLine={false} tickFormatter={(v) => (todayIsNow && v === todayTick ? "hoje" : String(v))} />
        <YAxis type="number" domain={[plan.yMin, plan.yMax]} ticks={plan.ticks} width={CHART.yAxisWidth} tick={{ ...MONEY, fontSize: 11, fill: T.inkLight }} tickLine={false} axisLine={false} tickFormatter={(v) => fmtAxisBR(v, money.symbol)} />
        <Tooltip content={<RhythmTooltipV4 currency={money.currency} />} />
        {todayIsNow && spentV != null ? <ReferenceLine segment={[{ x: todayTick, y: spentV }, { x: todayTick, y: plan.yMin }]} stroke={T.inkLight} strokeDasharray="1 3" strokeWidth={1} /> : null}
        {expectedSeries.some((v) => v != null) ? <Line type="monotone" dataKey="proj" stroke="#9CA3AF" strokeWidth={1.5} strokeDasharray="5 3" dot={false} isAnimationActive={false} /> : null}
        <Line type="monotone" dataKey="real" stroke={tone.line} strokeWidth={2.5} dot={false} connectNulls={false} isAnimationActive={false} />
      </ComposedChart>
      <RhythmLabels plan={plan} width={width} height={height} tone={tone} spentText={spentText} expectedText={expectedText} />
    </div>
  );
}

/** Seção "ritmo": gasto acumulado vs. projeção linear. */
export function RhythmSection({ vm }) {
  const { apiFailedNoSummary, isPeriodWithoutActivity, refetch, rhythmSafe, monthlyIncome, labelRange, appliedRange: selectedRange, isMobile, onNewTx, onNav, periodInOneMonth, paceTone } = vm;
  // Os números em tela são do `labelRange`; o seletor pode já estar no período seguinte.
  const appliedRange = labelRange ?? selectedRange;
  const status = vm.sections?.rhythm ?? "ready";
  const phase = useSkeletonGate(status === "loading", "rhythm");
  const chartHeight = isMobile ? 170 : 210;
  const skeletonNow = status === "loading" || phase === "blank" || phase === "skeleton";
  const { sentinel, minHeight } = useSectionHeight(vm.shapeOrgId ?? vm.organizationId, `rhythm${isMobile ? "-m" : ""}`, { skeleton: skeletonNow, hidden: phase === "blank", morph: false });
  // O previsto é da RENDA MENSAL do perfil (renda ÷ dias do mês × dia), não da receita do período nem do gasto.
  const start = parseLocalYmd(appliedRange?.start);
  const end = parseLocalYmd(appliedRange?.end);
  const periodDays = start && end ? daysInclusive(start, end) : rhythmSafe.length;
  const daysInMonth = start ? new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate() : periodDays;
  // Período que não cabe num mês civil não tem previsto (renda é MENSAL): linha neutra, sem veredito.
  const expectedSeries = periodInOneMonth
    ? expectedByIncome(monthlyIncome, rhythmSafe.length, periodDays, daysInMonth)
    : rhythmSafe.map(() => null);
  // Mesmo tom do card (`paceTone` do modelo, sobre o gasto líquido).
  const toneName = periodInOneMonth ? paceTone : null;
  const tone = { ...(TONE_COLORS[toneName] ?? NEUTRAL_TONE), name: toneName ?? "none" };
  return (
    <Card style={{ padding: "20px 20px 14px", boxShadow: "none", display: "flex", flexDirection: "column", minWidth: 0, minHeight: skeletonNow ? minHeight : 0 }}>
      {sentinel}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 10 }}>
        <div>
          <div style={{ ...G, fontSize: 16, fontWeight: 600, color: T.ink }}>Ritmo de gastos</div>
          <div style={{ ...G, fontSize: 11, color: T.inkLight, marginTop: 2 }}>Gasto acumulado no mês contra o previsto pela sua renda.</div>
        </div>
        <button type="button" onClick={() => onNav?.("rhythm")} style={{ ...G, background: "none", border: "none", padding: 0, fontSize: 12, fontWeight: 600, color: T.blue, cursor: "pointer", whiteSpace: "nowrap", ...(isMobile ? touchHeight(16) : null) }}>
          Abrir ritmo
        </button>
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
      ) : status === "loading" || phase === "blank" || phase === "skeleton" ? (
        <SkelPhase.Provider value={phase}>
          <div data-testid="rhythm-skeleton" aria-busy="true">
            <SkelBlock height={chartHeight} />
          </div>
        </SkelPhase.Provider>
      ) : status === "error" ? (
        <SectionError text="Não foi possível carregar o ritmo de gastos." onRetry={vm.retry?.rhythm ?? refetch} minHeight={chartHeight} />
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
        vm.periodMoney?.split ? (
          // Sem cotação o total do período não existe e a curva é escalada sobre ele: não há o que desenhar.
          <div data-testid="rhythm-split" data-tone="none" role="status" style={{ ...G, height: isMobile ? 170 : 210, display: "flex", flexDirection: "column", justifyContent: "center", gap: 6, fontSize: 13, lineHeight: 1.5, color: T.inkMid }}>
            <span>Não deu para converter as moedas agora, então o ritmo não pode ser desenhado.</span>
            <span>
              Gasto no período:{" "}
              <b style={{ ...MONEY, color: T.ink }}>
                <SideBySide items={vm.periodMoney.split} format={(r) => fmtAbsIn(r.expenses, r.currency)} />
              </b>
            </span>
          </div>
        ) : (
          <>
            <div className={phase === "enter" ? "fincla-data-in" : undefined}>
              <RhythmChart vm={vm} tone={tone} expectedSeries={expectedSeries} />
            </div>
            <ConversionReceipt testId="rhythm-receipt" text={vm.periodMoney?.expenseReceipt} style={{ marginTop: 6 }} />
          </>
        )
      )}
    </Card>
  );
}
