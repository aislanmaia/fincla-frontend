import React from "react";
import { T } from "../tokens";
import { G } from "../typography";
import { Breadcrumb, PageTitle } from "../components/primitives";
import { useDashboardModel } from "../features/dashboard/useDashboardModel.js";
import { DashboardPeriodSelector } from "../features/dashboard/DashboardPeriodSelector.jsx";
import { DashboardAlerts } from "../features/dashboard/DashboardAlerts.jsx";
import { MainCard } from "../features/dashboard/MainCard.jsx";
import { InsightCard } from "../features/dashboard/InsightCard.jsx";
import { KpiSection } from "../features/dashboard/KpiSection.jsx";
import { RhythmSection } from "../features/dashboard/RhythmSection.jsx";
import { WhereItWentSection } from "../features/dashboard/WhereItWentSection.jsx";
import { RecentTransactionsSection } from "../features/dashboard/RecentTransactionsSection.jsx";
import { InvoicesSection } from "../features/dashboard/InvoicesSection.jsx";
import { UpcomingSection } from "../features/dashboard/UpcomingSection.jsx";
import { DashboardEmptyState } from "../features/dashboard/DashboardEmptyState.jsx";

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
}) {
  const { mounted, isMobile } = stateCtrl;
  const model = useDashboardModel({ organizationId, declaredMonthlyIncome, transactionsRefreshToken });

  const anim = (d = 0) => ({
    opacity: mounted ? 1 : 0,
    transform: mounted ? "translateY(0)" : "translateY(12px)",
    transition: `opacity 0.45s ${d}s, transform 0.45s ${d}s`,
  });
  const vm = { ...model, isMobile, onNav, onNewTx, anim, extraRecs, onboardingData };

  if (model.showEmptyState) return <DashboardEmptyState vm={vm} />;

  const twoCols = isMobile ? "1fr" : "1fr 300px";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18, position: "relative" }}>
      <div style={{ position: "absolute", inset: 0, background: model.showNeutralLiveHero ? T.bg : model.mood.bgFx, pointerEvents: "none", zIndex: 0, transition: "background 0.18s" }} />

      <div style={{ position: "relative", zIndex: 1, paddingTop: 4 }}>
        <Breadcrumb label="Início" />
        <PageTitle sans="Visão" serif="Geral" />
      </div>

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

      <div style={{ ...anim(0.06), display: "grid", gridTemplateColumns: twoCols, gap: 14, position: "relative", zIndex: 1 }}>
        <MainCard vm={vm} />
        <InsightCard vm={vm} />
      </div>

      <KpiSection vm={vm} />

      <div style={{ ...anim(0.14), display: "grid", gridTemplateColumns: twoCols, gap: 14, position: "relative", zIndex: 1, alignItems: "stretch" }}>
        <RhythmSection vm={vm} />
        <WhereItWentSection vm={vm} />
      </div>

      <InvoicesSection vm={vm} />

      <div style={{ ...anim(0.18), display: "grid", gridTemplateColumns: twoCols, gap: 14, position: "relative", zIndex: 1 }}>
        <RecentTransactionsSection vm={vm} />
        <UpcomingSection vm={vm} />
      </div>
    </div>
  );
}
