import React from "react";
import { useDashboardModel } from "../features/dashboard/useDashboardModel.js";
import { DashboardAlerts } from "../features/dashboard/DashboardAlerts.jsx";
import { MainCard } from "../features/dashboard/MainCard.jsx";
import { OverviewHeader } from "../features/dashboard/OverviewHeader.jsx";
import { RhythmSection } from "../features/dashboard/RhythmSection.jsx";
import { WhereItWentSection } from "../features/dashboard/WhereItWentSection.jsx";
import { RecentTransactionsSection } from "../features/dashboard/RecentTransactionsSection.jsx";
import { InvoicesCard } from "../features/dashboard/InvoicesCard.jsx";
import { UpcomingCard } from "../features/dashboard/UpcomingCard.jsx";
import { useUpcomingRecurrences } from "../features/dashboard/useUpcomingRecurrences.js";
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
  const upcoming = useUpcomingRecurrences({ organizationId, refreshKey: transactionsRefreshToken });
  const model = useDashboardModel({ organizationId, declaredMonthlyIncome, transactionsRefreshToken, isMobile });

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
      <OverviewHeader vm={vm} />

      <DashboardAlerts vm={vm} />

      <div style={{ ...anim(0.06), position: "relative", zIndex: 1 }}>
        <MainCard vm={vm} />
      </div>

      <div style={{ ...anim(0.14), display: "grid", gridTemplateColumns: twoCols, gap: 14, position: "relative", zIndex: 1, alignItems: "stretch" }}>
        <RhythmSection vm={vm} />
        <WhereItWentSection vm={vm} />
      </div>

      {/* Sem faturas a mostrar o card não existe: nenhuma célula, nenhum vão. */}
      {model.invoices.hasContent ? (
        <div data-testid="invoices-slot">
          <InvoicesCard vm={vm} />
        </div>
      ) : null}

      {/* Sem nada a vencer o card não existe e a grade não reserva a coluna dele (nem o vão). */}
      <div data-testid="dashboard-bottom-grid" style={{ ...anim(0.18), display: "grid", gridTemplateColumns: upcoming.hasContent ? twoCols : "1fr", gap: 14, position: "relative", zIndex: 1 }}>
        <RecentTransactionsSection vm={vm} />
        <UpcomingCard vm={vm} upcoming={upcoming} />
      </div>
    </div>
  );
}
