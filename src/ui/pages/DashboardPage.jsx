import React, { useEffect, useState } from "react";
import { T } from "../tokens";
import { G } from "../typography";
import { useDashboardModel } from "../features/dashboard/useDashboardModel.js";
import { DashboardPeriodSelector } from "../features/dashboard/DashboardPeriodSelector.jsx";
import { DashboardAlerts } from "../features/dashboard/DashboardAlerts.jsx";
import { MainCard } from "../features/dashboard/MainCard.jsx";
import { OverviewHeader } from "../features/dashboard/OverviewHeader.jsx";
import { RhythmSection } from "../features/dashboard/RhythmSection.jsx";
import { WhereItWentSection } from "../features/dashboard/WhereItWentSection.jsx";
import { RecentTransactionsSection } from "../features/dashboard/RecentTransactionsSection.jsx";
import { InvoicesSection } from "../features/dashboard/InvoicesSection.jsx";
import { UpcomingSection } from "../features/dashboard/UpcomingSection.jsx";
import { DashboardEmptyState } from "../features/dashboard/DashboardEmptyState.jsx";

/** `true` só depois de `ms` seguidos de `on` (a barra de progresso não pisca em carga curta). */
function useDelayedFlag(on, ms) {
  const [flag, setFlag] = useState(false);
  useEffect(() => {
    if (!on) {
      setFlag(false);
      return undefined;
    }
    const id = window.setTimeout(() => setFlag(true), ms);
    return () => window.clearTimeout(id);
  }, [on, ms]);
  return flag;
}

/**
 * Visão Geral = esqueleto de seções. Cada seção vive no próprio arquivo em
 * `features/dashboard/` e só lê o modelo (`useDashboardModel`); aqui ficam a ordem,
 * as grades e a animação de entrada.
 */
export function DashboardPage({
  onNav,
  stateCtrl,
  dataMode = "live",
  onboardingData = null,
  extraRecs = [],
  onNewTx,
  organizationId = null,
  /** Renda mensal DECLARADA da organização (`null` = não declarou). */
  declaredMonthlyIncome = null,
  /** Sobe a cada transação salva (App): recarrega os cards da Visão Geral. */
  transactionsRefreshToken = 0,
  /** A sessão terminou de carregar? Sem isso, "sem organização" seria confundido com "ainda carregando". */
  sessionSettled = true,
}) {
  const { mounted, isMobile } = stateCtrl;
  const model = useDashboardModel({ organizationId, declaredMonthlyIncome, transactionsRefreshToken, sessionSettled });

  const anim = (d = 0) => ({
    opacity: mounted ? 1 : 0,
    transform: mounted ? "translateY(0)" : "translateY(12px)",
    transition: `opacity 0.45s ${d}s, transform 0.45s ${d}s`,
  });
  const showLoadbar = useDelayedFlag(model.isRefreshing, 180);
  const vm = { ...model, isMobile, onNav, onNewTx, anim, extraRecs, onboardingData };

  if (model.showEmptyState) return <DashboardEmptyState vm={vm} />;

  const twoCols = isMobile ? "1fr" : "1fr 300px";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18, position: "relative" }}>
      <OverviewHeader vm={vm} />

      <DashboardAlerts vm={vm} />

      <div style={{ ...anim(0.03), position: "relative", zIndex: 1 }}>
        <DashboardPeriodSelector
          isMobile={isMobile}
          presetId={model.periodPreset}
          onPresetChange={model.setPeriodPreset}
          customStart={model.customStart}
          customEnd={model.customEnd}
          onCustomDatesChange={model.onCustomDatesChange}
        />
        {/* Barra de direção da troca de período: absoluta, ocupa espaço nenhum (nada se move). */}
        <div
          className="fincla-loadbar"
          aria-hidden="true"
          data-testid="period-loadbar"
          style={{ position: "absolute", left: 0, right: 0, bottom: -6, height: 2, borderRadius: 2, visibility: showLoadbar ? "visible" : "hidden", pointerEvents: "none" }}
        />
        <div
          style={{
            ...G,
            marginTop: 8,
            fontSize: 11,
            color: T.inkLight,
            lineHeight: 1.45,
            maxWidth: isMobile ? "100%" : 480,
          }}
        >
          Os cards abaixo usam o período escolhido. Próximos débitos: sempre os próximos 14 dias.
        </div>
      </div>

      <div style={{ ...anim(0.06), position: "relative", zIndex: 1 }}>
        <MainCard vm={vm} />
      </div>

      <div data-testid="period-dim" aria-busy={model.isRefreshing ? "true" : undefined} style={{ ...model.dimStyle, position: "relative", zIndex: 1 }}>
      <div style={{ ...anim(0.14), display: "grid", gridTemplateColumns: twoCols, gap: 14, position: "relative", zIndex: 1, alignItems: "stretch" }}>
        <RhythmSection vm={vm} />
        <WhereItWentSection vm={vm} />
      </div>
      </div>

      <InvoicesSection vm={vm} />

      <div style={{ ...anim(0.18), display: "grid", gridTemplateColumns: twoCols, gap: 14, position: "relative", zIndex: 1 }}>
        <RecentTransactionsSection vm={vm} />
        <UpcomingSection vm={vm} />
      </div>
    </div>
  );
}
