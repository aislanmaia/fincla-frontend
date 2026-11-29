import React, { useEffect, useState } from "react";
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
import { readShape, writeShape } from "../features/dashboard/dashboardShape.js";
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
  const upcomingLive = useUpcomingRecurrences({ organizationId, refreshKey: transactionsRefreshToken });
  const model = useDashboardModel({ organizationId, declaredMonthlyIncome, transactionsRefreshToken, sessionSettled, isMobile });

  const anim = (d = 0) => ({
    opacity: mounted ? 1 : 0,
    transform: mounted ? "translateY(0)" : "translateY(12px)",
    transition: `opacity 0.45s ${d}s, transform 0.45s ${d}s`,
  });
  // Sessão ainda carregando: os próximos 14 dias também estão por chegar.
  const upcoming = model.sessionPending ? { ...upcomingLive, status: "loading", rows: [], hasContent: false } : upcomingLive;
  // O formato da próxima visita: havia faturas dos cartões? (só com a leitura feita)
  const invoicesStatus = model.invoices.status;
  const invoiceCount = model.invoices.entries?.length ?? 0;
  useEffect(() => {
    if (organizationId && invoicesStatus === "ready") writeShape(organizationId, { invoiceRows: invoiceCount });
  }, [organizationId, invoicesStatus, invoiceCount]);
  const showLoadbar = useDelayedFlag(model.isRefreshing, 180);
  const vm = { ...model, showLoadbar, isMobile, onNav, onNewTx, anim, extraRecs, onboardingData };

  if (model.showEmptyState) return <DashboardEmptyState vm={vm} />;

  const twoCols = isMobile ? "minmax(0, 1fr)" : "minmax(0, 1fr) 300px";
  // A coluna dos "Próximos 14 dias" já fica reservada enquanto se sabe que (na última visita) havia itens.
  const reserveUpcoming = upcoming.hasContent || (upcoming.status === "loading" && readShape(model.shapeOrgId).upcomingRows > 0);
  const reserveInvoices = model.invoices.status === "loading" && readShape(model.shapeOrgId).invoiceRows > 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18, position: "relative" }}>
      <OverviewHeader vm={vm} />

      <DashboardAlerts vm={vm} />

      <div style={{ ...anim(0.06), position: "relative", zIndex: 1 }}>
        <MainCard vm={vm} />
      </div>

      <div data-testid="period-dim" aria-busy={model.isRefreshing ? "true" : undefined} style={{ ...model.dimStyle, position: "relative", zIndex: 1 }}>
        <div style={{ ...anim(0.14), display: "grid", gridTemplateColumns: twoCols, gap: 14, position: "relative", zIndex: 1, alignItems: "stretch" }}>
          <RhythmSection vm={vm} />
          <WhereItWentSection vm={vm} />
        </div>
      </div>

      {/* Sem faturas a mostrar o card não existe: nenhuma célula, nenhum vão. Carregando, o espaço já fica reservado
          quando na última visita havia faturas (esqueleto no próprio card). */}
      {model.invoices.hasContent || reserveInvoices ? (
        <div data-testid="invoices-slot">
          <InvoicesCard vm={vm} />
        </div>
      ) : null}

      {/* Sem nada a vencer o card não existe e a grade não reserva a coluna dele (nem o vão). */}
      <div data-testid="dashboard-bottom-grid" style={{ ...anim(0.18), display: "grid", gridTemplateColumns: reserveUpcoming ? twoCols : "minmax(0, 1fr)", gap: 14, position: "relative", zIndex: 1 }}>
        <RecentTransactionsSection vm={vm} />
        <UpcomingCard vm={vm} upcoming={upcoming} />
      </div>
    </div>
  );
}
