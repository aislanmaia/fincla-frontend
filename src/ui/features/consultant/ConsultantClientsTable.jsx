import React from "react";

import { Card } from "../../components/primitives";
import { T } from "../../tokens";
import { G, NUM } from "../../typography";
import { DEBT_PCT_INCOMPLETE_HINT, fmtDebtPct, fmtMoney, isDebtPctIncomplete } from "./consultantFormat";
import { Avatar, Icon, RiskBadge } from "./consultantUi";
import { HealthScoreControl } from "./HealthScoreControl";
import { ConsultantClientActions } from "./ConsultantClientActions";

const TH = { ...G, fontSize: 11, fontWeight: 700, color: T.inkLight, textTransform: "uppercase", letterSpacing: "0.06em", textAlign: "left", padding: "11px 18px", whiteSpace: "nowrap", background: T.bg };
const TD = { ...G, fontSize: 13, color: T.ink, padding: "12px 18px", borderTop: `1px solid ${T.border}`, whiteSpace: "nowrap", verticalAlign: "middle" };

const debtColor = (v) => (v <= 30 ? T.green : v <= 50 ? T.amber : T.red);

function Row({ client, onOpenClient, onRelease, onRegenerate, onEvaluate, onRecomputeHealth, evaluateLocked }) {
  const debt = Number(client.debt_pct) || 0;
  const trendUp = client.trend === "up";
  const trendDown = client.trend === "down";
  const trendColor = trendUp ? T.green : trendDown ? T.red : T.inkLight;
  return (
    <tr
      onClick={() => onOpenClient?.(client.organization_id)}
      style={{ cursor: "pointer" }}
    >
      <td style={{ ...TD, minWidth: 200 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
          <Avatar name={client.client_name} seed={client.organization_id} size={34} />
          <div style={{ minWidth: 0 }}>
            <div style={{ ...G, fontSize: 13, fontWeight: 700, color: T.ink, overflow: "hidden", textOverflow: "ellipsis" }}>{client.client_name}</div>
            <div style={{ ...G, fontSize: 11, color: T.inkLight, overflow: "hidden", textOverflow: "ellipsis" }}>{client.organization_name}</div>
          </div>
        </div>
      </td>
      <td style={TD}>
        <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
          <HealthScoreControl
            health={client.health}
            computedAt={client.health_computed_at}
            size={32}
            stroke={4}
            align="left"
            onRecompute={() => onRecomputeHealth?.(client.organization_id)}
          />
          <RiskBadge health={client.health} />
        </div>
      </td>
      <td style={{ ...TD, ...NUM, fontWeight: 700 }}>{fmtMoney(client.patrimonio, client.currency ?? null)}</td>
      <td style={TD}>
        <span title={isDebtPctIncomplete(client) ? DEBT_PCT_INCOMPLETE_HINT : undefined} style={{ ...G, ...NUM, fontSize: 12.5, fontWeight: 700, color: debtColor(debt) }}>{fmtDebtPct(debt, !isDebtPctIncomplete(client))}</span>
      </td>
      <td style={{ ...TD, textAlign: "center" }} title={`Tendência: ${client.trend}`}>
        <Icon name={trendUp ? "up" : trendDown ? "down" : "trending"} size={15} color={trendColor} />
      </td>
      <td style={{ ...TD, textAlign: "right", position: "sticky", right: 0, background: T.surface, boxShadow: `-8px 0 8px -8px ${T.border}` }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "inline-flex", justifyContent: "flex-end" }}>
          <ConsultantClientActions
            enterClient={client}
            onOpen={() => onOpenClient?.(client.organization_id)}
            showOpen
            onRelease={onRelease ? () => onRelease(client) : undefined}
          releaseLabel={`Liberar vaga de ${client.client_name}`}
          pending={!!client.pending_activation}
            onRegenerate={() => onRegenerate?.(client.organization_id)}
            onEvaluate={onEvaluate ? () => onEvaluate(client) : undefined}
            evaluateLocked={evaluateLocked}
            radius={7}
            pad="6px 8px"
          />
        </div>
      </td>
    </tr>
  );
}

/**
 * Visão densa da carteira (RF.6, fiel a `ClientRow` da referência): Cliente
 * (Avatar+nome+org) · Saúde (HealthRing+RiskBadge) · Patrimônio · Renda compr. ·
 * Tendência · ações. Linha clicável → relatório. `clients` já filtrados/ordenados
 * pela página. Rola horizontalmente no mobile (largura total, sem faixas laterais).
 */
export function ConsultantClientsTable({ clients = [], onOpenClient, onRelease, onRegenerate, onEvaluate, onRecomputeHealth, evaluateLocked = false }) {
  return (
    <Card style={{ padding: 0, overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 720 }}>
        <thead>
          <tr>
            <th style={TH}>Cliente</th>
            <th style={TH}>Saúde</th>
            <th style={TH}>Patrimônio</th>
            <th style={TH}>Renda compr.</th>
            <th style={{ ...TH, textAlign: "center" }}>Tendência</th>
            <th style={{ ...TH, textAlign: "right", position: "sticky", right: 0 }} aria-label="Ações" />
          </tr>
        </thead>
        <tbody>
          {clients.map((client) => (
            <Row
              key={client.organization_id}
              client={client}
              onRelease={onRelease}
              onOpenClient={onOpenClient}
              onRegenerate={onRegenerate}
              onEvaluate={onEvaluate}
              onRecomputeHealth={onRecomputeHealth}
              evaluateLocked={evaluateLocked}
            />
          ))}
        </tbody>
      </table>
    </Card>
  );
}
