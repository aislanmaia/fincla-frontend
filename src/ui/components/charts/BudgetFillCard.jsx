import { T } from "../../tokens";
import { G, NUM } from "../../typography";

/**
 * Família 4 — Opção D: Mini-card de Orçamento vs Realizado com preenchimento
 * proporcional no fundo e badge de percentual à direita.
 */
export function BudgetFillCard({
  name,
  note,
  spentLabel,
  goalLabel,
  percent = 0,
  color = T.blue,
  badgeBg = T.blueLight,
  onClick,
}) {
  const clampedPct = Math.max(0, Math.min(100, Number(percent) || 0));
  const roundedPct = Math.round(Number(percent) || 0);
  const Tag = onClick ? "button" : "div";

  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      data-testid="budget-fill-card"
      style={{
        position: "relative",
        overflow: "hidden",
        width: "100%",
        textAlign: "left",
        background: T.surface,
        border: `1px solid ${T.border}`,
        borderRadius: 11,
        padding: "11px 13px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        cursor: onClick ? "pointer" : "default",
        boxSizing: "border-box",
      }}
    >
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: `${clampedPct}%`,
          background: color,
          opacity: 0.11,
          pointerEvents: "none",
          transition: "width 260ms ease",
        }}
      />
      <div style={{ position: "relative", minWidth: 0, flex: 1 }}>
        <div
          style={{
            ...G,
            fontSize: 13,
            fontWeight: 700,
            color: T.ink,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {name}
        </div>
        {note && (
          <div style={{ ...G, fontSize: 11, color: T.inkGhost, marginTop: 1 }}>
            {note}
          </div>
        )}
      </div>
      <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
        <div style={{ ...G, ...NUM, textAlign: "right", fontSize: 12.5 }}>
          <strong style={{ color: T.ink, display: "block", lineHeight: 1.2 }}>{spentLabel}</strong>
          {goalLabel && (
            <span style={{ fontSize: 11, color: T.inkGhost }}>meta {goalLabel}</span>
          )}
        </div>
        <span
          style={{
            ...G,
            ...NUM,
            fontSize: 11,
            fontWeight: 700,
            padding: "2px 8px",
            borderRadius: 999,
            background: badgeBg,
            color,
            minWidth: 42,
            textAlign: "center",
          }}
        >
          {roundedPct}%
        </span>
      </div>
    </Tag>
  );
}
