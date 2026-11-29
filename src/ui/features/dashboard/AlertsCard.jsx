import React, { useState } from "react";
import { ChevronRight } from "lucide-react";
import { T } from "../../tokens";
import { G } from "../../typography";
import { AlertsDrawer, Headline, LevelChip } from "./AlertsDrawer.jsx";
import {
  CARD_MAX_LINES,
  actionableAlerts,
  hiddenText,
  isAllClear,
  onTrackSummary,
  positiveText,
  rhythmLine,
  todayLabel,
} from "./overviewAlertsView.js";

const LINE_STYLE = { display: "flex", alignItems: "center", gap: 12, padding: "8px 0", borderTop: `1px solid ${T.grayLight}` };

/**
 * Avisos de hoje DENTRO do card principal (coluna da direita, abaixo da barra da renda):
 * a linha do ritmo primeiro, depois até 3 de Urgente/Atenção na ordem do servidor e UMA linha
 * resumo do "Em dia". `afterLines` (celular: a ação do estado) fica entre as linhas e "Ver detalhes".
 * O bloco inteiro é clicável e abre a gaveta; sem avisos o positivo é o conteúdo.
 */
export function AlertsBlock({ vm, afterLines = null }) {
  const { organizationId, signals, isMobile, onNav, appliedRange, todayYmd, periodHasToday, pace, exp, paceTone, totalsKnown, fmtAbs } = vm;
  const response = signals?.alertsResponse ?? null;
  const [drawer, setDrawer] = useState({ open: false, alertId: null });
  if (!response) return null;

  const allClear = isAllClear(response);
  const actionable = actionableAlerts(response.alerts);
  const shown = actionable.slice(0, CARD_MAX_LINES);
  const hidden = actionable.slice(CARD_MAX_LINES);
  const summary = allClear ? null : onTrackSummary(response.alerts);
  // Avisos de hoje: com período encerrado o ritmo do período não entra (só o que é de hoje).
  const rhythm = rhythmLine({ pace: periodHasToday ? pace : null, spent: exp, tone: paceTone, totalsKnown, fmtAbs });
  // Etiqueta sempre que o período não é o mês corrente em andamento (encerrado, futuro, vários meses).
  const monthKey = (ymd) => String(ymd).slice(0, 7);
  const isCurrentMonthRunning = Boolean(appliedRange?.start && appliedRange?.end)
    && periodHasToday
    && monthKey(appliedRange.start) === monthKey(todayYmd)
    && monthKey(appliedRange.end) === monthKey(todayYmd);
  const periodEnded = Boolean(appliedRange?.end) && !isCurrentMonthRunning;

  const open = () => {
    // Um aviso só (Urgente ou Atenção): a gaveta abre direto no detalhe dele.
    setDrawer({ open: true, alertId: actionable.length === 1 ? actionable[0].id : null });
  };

  return (
    <>
      <div
        data-testid="alerts-card"
        role="button"
        tabIndex={0}
        onClick={open}
        onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); open(); } }}
        style={{ display: "flex", flexDirection: "column", gap: 6, cursor: "pointer", minWidth: 0 }}
      >
        {periodEnded ? (
          <div>
            <span data-testid="alerts-today-label" style={{ ...G, fontSize: 11, fontWeight: 700, color: T.inkMid, background: T.grayLight, borderRadius: 999, padding: "2px 8px" }}>
              {todayLabel(response.as_of_date)}
            </span>
          </div>
        ) : null}
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {rhythm ? (
            <li data-testid="alerts-line" style={LINE_STYLE}>
              <LevelChip level={rhythm.level} />
              <Headline parts={rhythm.parts} />
            </li>
          ) : null}
          {allClear ? (
            <li data-testid="alerts-line" style={LINE_STYLE}>
              <LevelChip level="on_track" />
              <span data-testid="alerts-positive" style={{ ...G, fontSize: 14, color: T.ink }}>{positiveText(response)}</span>
            </li>
          ) : null}
          {shown.map((alert) => (
            <li key={alert.id} data-testid="alerts-line" style={LINE_STYLE}>
              <LevelChip level={alert.level} />
              <Headline alert={alert} />
            </li>
          ))}
          {summary ? (
            <li data-testid="alerts-line" style={LINE_STYLE}>
              <LevelChip level="on_track" />
              <Headline parts={summary} />
            </li>
          ) : null}
        </ul>
        {afterLines ? <div data-testid="alerts-after-lines" onClick={(e) => e.stopPropagation()} style={{ cursor: "default" }}>{afterLines}</div> : null}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <span data-testid="alerts-more" style={{ ...G, fontSize: 12, color: T.inkLight }}>{hiddenText(hidden)}</span>
          <span style={{ ...G, display: "inline-flex", alignItems: "center", gap: 2, fontSize: 13, fontWeight: 600, color: T.blue }}>
            {actionable.length >= 2 ? "Ver todos os avisos" : "Ver detalhes"} <ChevronRight size={14} aria-hidden />
          </span>
        </div>
      </div>
      {drawer.open ? (
        <AlertsDrawer
          response={response}
          organizationId={organizationId}
          alertId={drawer.alertId}
          isMobile={isMobile}
          onSelect={(alertId) => setDrawer({ open: true, alertId })}
          onClose={() => setDrawer({ open: false, alertId: null })}
          onNav={onNav}
        />
      ) : null}
    </>
  );
}
