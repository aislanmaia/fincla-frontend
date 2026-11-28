import React, { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Card } from "../../components/primitives";
import { T } from "../../tokens";
import { G } from "../../typography";
import { AlertsDrawer, Headline, LevelChip } from "./AlertsDrawer.jsx";
import {
  CARD_MAX_LINES,
  actionableAlerts,
  isAllClear,
  positiveText,
  todayLabel,
} from "./overviewAlertsView.js";

/** Card de avisos: até 3 linhas na ordem do servidor + "+N"; o card inteiro abre a gaveta. */
function AlertsCard({ vm, response }) {
  const { isMobile, onNav, appliedRange, todayYmd } = vm;
  const [drawer, setDrawer] = useState({ open: false, alertId: null });

  const allClear = isAllClear(response);
  const actionable = actionableAlerts(response.alerts);
  const onTrack = response.alerts.filter((a) => a.level === "on_track");
  // Sem avisos de atenção: o positivo é o conteúdo (e as linhas "Em dia" vêm depois dele).
  const lines = allClear ? onTrack : response.alerts;
  const positive = allClear ? positiveText(response) : null;
  const room = allClear ? CARD_MAX_LINES - 1 : CARD_MAX_LINES;
  const shown = lines.slice(0, room);
  const hidden = lines.length - shown.length;
  const openable = response.alerts.length > 0;
  const periodEnded = Boolean(appliedRange?.end) && appliedRange.end < todayYmd;

  const open = () => {
    // Um aviso só (Urgente ou Atenção): a gaveta abre direto no detalhe dele.
    const only = actionable.length === 1 ? actionable[0].id : null;
    setDrawer({ open: true, alertId: only });
  };
  const close = () => setDrawer({ open: false, alertId: null });

  return (
    <>
      <Card
        data-testid="alerts-card"
        role={openable ? "button" : undefined}
        tabIndex={openable ? 0 : undefined}
        onClick={openable ? open : undefined}
        onKeyDown={openable ? (e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); open(); } } : undefined}
        style={{ padding: isMobile ? 16 : "18px 24px", borderRadius: 16, cursor: openable ? "pointer" : "default", display: "flex", flexDirection: "column", gap: 10, position: "relative", zIndex: 1 }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={{ ...G, fontSize: 12, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: T.inkLight }}>Avisos</span>
          {periodEnded ? (
            <span data-testid="alerts-today-label" style={{ ...G, fontSize: 11, fontWeight: 700, color: T.inkMid, background: T.grayLight, borderRadius: 999, padding: "2px 8px" }}>
              {todayLabel(response.as_of_date)}
            </span>
          ) : null}
        </div>
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {positive ? (
            <li data-testid="alerts-line" style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 0", borderTop: `1px solid ${T.grayLight}` }}>
              <LevelChip level="on_track" />
              <span data-testid="alerts-positive" style={{ ...G, fontSize: 14, color: T.ink }}>{positive}</span>
            </li>
          ) : null}
          {shown.map((alert) => (
            <li key={alert.id} data-testid="alerts-line" style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 0", borderTop: `1px solid ${T.grayLight}` }}>
              <LevelChip level={alert.level} />
              <Headline alert={alert} />
            </li>
          ))}
        </ul>
        {openable ? (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <span data-testid="alerts-more" style={{ ...G, fontSize: 12, color: T.inkLight }}>
              {hidden > 0 ? `+${hidden} ${hidden === 1 ? "aviso" : "avisos"}` : ""}
            </span>
            <span style={{ ...G, display: "inline-flex", alignItems: "center", gap: 2, fontSize: 13, fontWeight: 600, color: T.blue }}>
              {actionable.length >= 2 ? "Ver todos os avisos" : "Ver detalhes"} <ChevronRight size={14} aria-hidden />
            </span>
          </div>
        ) : null}
      </Card>
      {drawer.open ? (
        <AlertsDrawer
          response={response}
          alertId={drawer.alertId}
          isMobile={isMobile}
          onSelect={(alertId) => setDrawer({ open: true, alertId })}
          onClose={close}
          onNav={onNav}
        />
      ) : null}
    </>
  );
}

/** Seção "avisos": o aviso de falha da API e o card dos avisos de hoje (#376). */
export function DashboardAlerts({ vm }) {
  const { dashboardData, refetch, anim, signals } = vm;
  const response = signals?.alertsResponse ?? null;
  return (
    <>
      {dashboardData.error ? (
        <div style={{ ...anim(0.01), position: "relative", zIndex: 1, background: T.amberLight, border: `1px solid ${T.amber}33`, borderRadius: 12, padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div style={{ ...G, fontSize: 12, color: T.inkMid, flex: "1 1 220px" }}>
            Não foi possível carregar o dashboard agora. Os valores abaixo podem estar incompletos até a próxima tentativa.
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => refetch()}
              style={{
                ...G,
                background: T.ink,
                color: "#fff",
                border: "none",
                borderRadius: 9,
                padding: "8px 14px",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Tentar novamente
            </button>
            <span style={{ ...G, fontSize: 11, fontWeight: 700, color: T.amber, maxWidth: "100%", wordBreak: "break-word" }}>
              API: {dashboardData.error}
            </span>
          </div>
        </div>
      ) : null}
      {response ? <div style={{ ...anim(0.02) }}><AlertsCard vm={vm} response={response} /></div> : null}
    </>
  );
}
