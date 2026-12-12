import { T } from "../../tokens";
import { G, NUM } from "../../typography";

const VIEWBOX = 184;
const CENTER = VIEWBOX / 2;
const RADIUS = 68;
const CIRC = 2 * Math.PI * RADIUS;
const STROKE_WIDTH = 18;
const ACTIVE_STROKE_WIDTH = 22;
/* Pontas arredondadas somam STROKE_WIDTH/2 de cada lado do traço: o respiro VISÍVEL entre duas fatias é
   (folga do traço − STROKE_WIDTH). Com folga 14 e traço 18 as pontas se sobrepunham (−4) e só sobrava um risco. */
const VISIBLE_GAP = 6;
const SEGMENT_GAP = STROKE_WIDTH + VISIBLE_GAP;

/**
 * Donut segmentado moderno (Opção A — Anel Arredondado).
 *
 * - Fatias com pontas arredondadas (`strokeLinecap="round"`) e respiro limpo.
 * - Miolo perfeitamente centralizado com transição dinâmica no hover.
 * - Hover bidirecional controlado via `activeKey` + `onActiveChange`.
 */
export function ModernDonut({
  arcs: allArcs = [],
  size = 160,
  activeKey = null,
  onActiveChange,
  onSliceClick,
  defaultLabel = "Total",
  defaultValue = "—",
  defaultSub = null,
  activeLabel = null,
  activeValue = null,
  activeSub = null,
  activeColor = null,
  ariaLabel = "Distribuição por categoria",
}) {
  // Fatia de valor zero não é fatia: sem ela o anel não ganha ponto fantasma nem folga à toa.
  const arcs = allArcs.filter((arc) => arc.fraction > 0);
  const hasMultiple = arcs.length > 1;
  const gap = hasMultiple ? SEGMENT_GAP : 0;

  const displayLabel = activeKey && activeLabel ? activeLabel : defaultLabel;
  const displayValue = activeKey && activeValue ? activeValue : defaultValue;
  const displaySub = activeKey && activeSub !== null ? activeSub : defaultSub;
  const labelColor = activeKey && activeColor && activeColor !== T.inkFaint ? activeColor : T.inkGhost;
  const isCompact = size < 136;

  return (
    <div
      data-testid="modern-donut"
      style={{
        position: "relative",
        width: size,
        height: size,
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        userSelect: "none",
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}
        role="img"
        aria-label={ariaLabel}
        style={{ overflow: "visible", display: "block" }}
      >
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          fill="none"
          stroke={T.grayLight}
          strokeWidth={STROKE_WIDTH}
        />
        <g transform={`rotate(-90 ${CENTER} ${CENTER})`}>
          {[...arcs].sort((a, b) => (a.key === activeKey) - (b.key === activeKey)).map((arc) => {
            const rawLen = arc.fraction * CIRC;
            const drawLen = hasMultiple ? Math.max(0.5, rawLen - gap) : rawLen;
            const dashOffset = -(arc.offset * CIRC) - gap / 2;
            const isActive = activeKey === arc.key;
            const isDimmed = Boolean(activeKey && !isActive);

            return (
              <circle
                key={arc.key}
                data-testid={`donut-slice-${arc.key}`}
                data-active={isActive ? "true" : "false"}
                cx={CENTER}
                cy={CENTER}
                r={RADIUS}
                fill="none"
                stroke={arc.color}
                strokeWidth={isActive ? ACTIVE_STROKE_WIDTH : STROKE_WIDTH}
                strokeLinecap={hasMultiple ? "round" : "butt"}
                strokeDasharray={`${drawLen} ${CIRC}`}
                strokeDashoffset={dashOffset}
                opacity={isDimmed ? 0.28 : arc.faded ? 0.4 : 1}
                style={{
                  cursor: "pointer",
                  transition: "opacity 180ms ease, stroke-width 200ms cubic-bezier(0.22, 1, 0.36, 1), filter 180ms ease",
                  filter: isActive ? "drop-shadow(0 3px 8px rgba(15,15,13,0.18))" : "none",
                }}
                onMouseEnter={() => onActiveChange?.(arc.key)}
                onMouseLeave={() => onActiveChange?.(null)}
                onClick={() => onSliceClick?.(arc.key)}
              />
            );
          })}
        </g>
      </svg>

      <div
        data-testid="donut-center"
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          pointerEvents: "none",
          padding: isCompact ? "0 16px" : "0 22px",
        }}
      >
        {displayLabel && (
          <span
            data-testid="donut-center-label"
            style={{
              ...G,
              fontSize: 11,
              fontWeight: 600,
              color: labelColor,
              maxWidth: isCompact ? 84 : 112,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              lineHeight: 1.2,
            }}
          >
            {displayLabel}
          </span>
        )}
        <span
          data-testid="donut-center-value"
          style={{
            ...G,
            ...NUM,
            fontSize: isCompact ? 13 : 16,
            fontWeight: 800,
            color: T.ink,
            letterSpacing: "-0.02em",
            lineHeight: 1.15,
            marginTop: 2,
          }}
        >
          {displayValue}
        </span>
        {displaySub && (
          <span
            data-testid="donut-center-sub"
            style={{
              ...G,
              ...NUM,
              fontSize: 11,
              fontWeight: 600,
              color: T.inkGhost,
              marginTop: 2,
              lineHeight: 1.15,
            }}
          >
            {displaySub}
          </span>
        )}
      </div>
    </div>
  );
}
