import React, { useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { T } from "../../tokens";
import { G } from "../../typography";
import { SkelPhase, SkelText } from "../../components/Skeleton.jsx";
import { AlertsDrawer, Headline, LevelChip } from "./AlertsDrawer.jsx";
import { readShape, writeShape } from "./dashboardShape.js";
import { useSkeletonGate } from "./useSkeletonGate.js";
import { useSectionHeight } from "./useSectionHeight.jsx";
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

/** Mesmo chip e mesma linha dos avisos de verdade, só que cinza: a caixa sai igual por construção. */
function AlertsSkeleton({ vm, phase }) {
  const rows = useMemo(() => Math.max(1, readShape(vm.shapeOrgId ?? vm.organizationId).alertLines), [vm.shapeOrgId, vm.organizationId]);  return (
    <SkelPhase.Provider value={phase}>
    <div data-testid="alerts-skeleton" aria-busy="true" style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {Array.from({ length: rows }, (_, i) => (
          <li key={i} style={LINE_STYLE}>
            <SkelText sample="Atenção" style={{ ...G, display: "inline-flex", justifyContent: "center", minWidth: 58, boxSizing: "border-box", padding: "3px 10px", borderRadius: 999, fontSize: 11, fontWeight: 700 }} />
            <span style={{ ...G, fontSize: 14 }}><SkelText sample="Lazer em 86% do orçamento" /></span>
          </li>
        ))}
      </ul>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <span style={{ ...G, fontSize: 12 }}>{"\u00A0"}</span>
        <span style={{ ...G, display: "inline-flex", alignItems: "center", gap: 2, fontSize: 13, fontWeight: 600 }}>
          <SkelText sample="Ver todos os avisos" /><span style={{ width: 14, height: 14 }} />
        </span>
      </div>
    </div>
    </SkelPhase.Provider>
  );
}

/**
 * Avisos de hoje DENTRO do card principal (coluna da direita, abaixo da barra da renda):
 * a linha do ritmo primeiro, depois até 3 de Urgente/Atenção na ordem do servidor e UMA linha
 * resumo do "Em dia". O bloco inteiro é clicável e abre a gaveta; sem avisos o positivo é o conteúdo.
 */
export function AlertsBlock({ vm }) {
  const response = vm.signals?.alertsResponse ?? null;
  const status = vm.sections?.alerts ?? "ready";
  const phase = useSkeletonGate(status === "loading", "alerts");
  const skeleton = status === "loading" || phase === "blank" || phase === "skeleton";
  const { sentinel, minHeight } = useSectionHeight(vm.shapeOrgId ?? vm.organizationId, `alerts${vm.isMobile ? "-m" : ""}`, { skeleton, hidden: phase === "blank", morph: false });
  if (!skeleton && !response) return null;
  return (
    <div style={{ minWidth: 0, minHeight: skeleton ? minHeight : undefined }}>
      {sentinel}
      {skeleton ? <AlertsSkeleton vm={vm} phase={phase} /> : <AlertsLoaded vm={vm} response={response} enter={phase === "enter"} />}
    </div>
  );
}

function AlertsLoaded({ vm, response, enter }) {
  const { isMobile, onNav, labelRange, todayYmd, periodHasToday, pace, exp, paceTone, totalsKnown, fmtAbs } = vm;
  // Os rótulos do dado seguem o intervalo dos números em tela, não o do seletor.
  const appliedRange = labelRange ?? vm.appliedRange;
  const [drawer, setDrawer] = useState({ open: false, alertId: null });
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

  const lineTotal = (rhythm ? 1 : 0) + (allClear ? 1 : 0) + shown.length + (summary ? 1 : 0);
  const orgId = vm.organizationId;
  useEffect(() => {
    if (orgId && lineTotal > 0) writeShape(orgId, { alertLines: lineTotal });
  }, [orgId, lineTotal]);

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
        className={enter ? "fincla-data-in" : undefined}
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
          organizationId={vm.organizationId}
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
