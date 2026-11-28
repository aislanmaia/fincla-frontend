import React from "react";
import { Card, InfoTip } from "../../components/primitives";
import { TrendingDown, TrendingUp } from "lucide-react";
import { T } from "../../tokens";
import { G, MONEY } from "../../typography";

/** Faixa de KPIs (receitas, despesas, comprometido, sobra). */
export function KpiSection({ vm }) {
  const { kpiItems, isMobile, onNewTx, anim } = vm;
  return (
    <div style={{ ...anim(0.1), display: "grid", gridTemplateColumns: isMobile ? "repeat(2,1fr)" : "repeat(4,1fr)", gap: 12, position: "relative", zIndex: 1 }}>
      {kpiItems.map(({ key, label, value, delta, up, emptyCta, tooltip }) => (
        <Card
          key={key}
          data-testid={
            key === "inc"
              ? "dashboard-kpi-receitas"
              : key === "exp"
                ? "dashboard-kpi-despesas"
                : key === "cmt"
                  ? "dashboard-kpi-comprometido"
                  : key === "left"
                    ? "dashboard-kpi-sobra"
                    : `dashboard-kpi-${key}`
          }
          style={{ padding: "16px 18px" }}
        >
          <div style={{ ...G, fontSize: 11, fontWeight: 500, color: T.inkMid, marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
            {label}
            {tooltip && <InfoTip width={280} text={tooltip} />}
          </div>
          <div style={{ ...MONEY, fontSize: 20, fontWeight: 700, color: T.ink, marginBottom: 4 }}>{value}</div>
          <div style={{ ...G, display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: up == null ? T.inkLight : up ? T.green : T.red }}>
            {up === true && <TrendingUp size={10} />}
            {up === false && <TrendingDown size={10} />}
            {delta}
          </div>
          {emptyCta ? (
            <button
              type="button"
              onClick={onNewTx}
              style={{
                ...G,
                marginTop: 10,
                width: "100%",
                background: T.redLight,
                color: T.red,
                border: "none",
                borderRadius: 7,
                padding: "6px 10px",
                fontSize: 11,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              + Nova transação
            </button>
          ) : null}
        </Card>
      ))}
    </div>
  );
}
