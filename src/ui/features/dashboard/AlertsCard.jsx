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

const LINE_STYLE = { borderTop: `1px solid ${T.grayLight}` };
// O alvo do toque ocupa a linha e passa 8 px para os lados (a largura do texto não muda).
const LINE_TARGET_STYLE = { display: "flex", alignItems: "center", gap: 12, padding: "8px", margin: "0 -8px", cursor: "pointer" };

/**
 * Uma linha do card. Tocar nela abre o detalhe do aviso (`alertId`) na gaveta; as que não são um aviso
 * (o ritmo, o positivo, o resumo do Em dia) abrem a lista. Sem botões: o toque é da linha inteira.
 */
function CardLine({ alertId = null, onOpenAlert, children }) {
  return (
    <li data-testid="alerts-line" style={LINE_STYLE} onClick={(e) => { e.stopPropagation(); onOpenAlert(alertId); }}>
      <div className="fincla-press" style={LINE_TARGET_STYLE}>{children}</div>
    </li>
  );
}

/**
 * Avisos de hoje DENTRO do card principal (coluna da direita, abaixo da barra da renda):
 * a linha do ritmo primeiro, depois até 3 de Urgente/Atenção na ordem do servidor e UMA linha
 * resumo do "Em dia". O bloco inteiro é clicável: "Ver detalhes" / "Ver todos os avisos" e o resto do bloco
 * abrem a LISTA completa (Urgente, Atenção e Em dia); tocar numa linha de aviso abre o detalhe dela na
 * mesma gaveta. Sem avisos o positivo é o conteúdo.
 */
export function AlertsBlock({ vm }) {
  const { organizationId, signals, isMobile, onNav, onNewTx, appliedRange, todayYmd, periodHasToday, pace, exp, paceTone, totalsKnown, fmtAbs } = vm;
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

  const open = (alertId = null) => setDrawer({ open: true, alertId });

  return (
    <>
      <div
        data-testid="alerts-card"
        role="button"
        tabIndex={0}
        onClick={() => open()}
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
            <CardLine onOpenAlert={open}>
              <LevelChip level={rhythm.level} />
              <Headline parts={rhythm.parts} />
            </CardLine>
          ) : null}
          {allClear ? (
            <CardLine onOpenAlert={open}>
              <LevelChip level="on_track" />
              <span data-testid="alerts-positive" style={{ ...G, fontSize: 14, color: T.ink }}>{positiveText(response)}</span>
            </CardLine>
          ) : null}
          {shown.map((alert) => (
            <CardLine key={alert.id} alertId={alert.id} onOpenAlert={open}>
              <LevelChip level={alert.level} />
              <Headline alert={alert} />
            </CardLine>
          ))}
          {summary ? (
            <CardLine onOpenAlert={open}>
              <LevelChip level="on_track" />
              <Headline parts={summary} />
            </CardLine>
          ) : null}
        </ul>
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
          rhythm={rhythm}
          onNewTx={onNewTx}
          onSelect={(alertId) => setDrawer({ open: true, alertId })}
          onClose={() => setDrawer({ open: false, alertId: null })}
          onNav={onNav}
        />
      ) : null}
    </>
  );
}
