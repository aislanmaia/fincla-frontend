import React, { useLayoutEffect, useState } from "react";
import { bandForWidth, cellOrder, gridStyles } from "../features/dashboard/dashboardLayout.js";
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
  /** Lugares reservados na grade: `{ invoices, upcoming }` (nós React). `null` = sem conteúdo (o bloco sai da grade). Sem slot valem o card de faturas e o de próximos 14 dias. */
  slots = {},
}) {
  const { mounted, isMobile } = stateCtrl;
  const [pageRef, band] = useContentBand();
  const upcomingData = useUpcomingRecurrences({ organizationId, refreshKey: transactionsRefreshToken });
  const model = useDashboardModel({ organizationId, declaredMonthlyIncome, transactionsRefreshToken });
  const anim = (d = 0) => ({
    opacity: mounted ? 1 : 0,
    transform: mounted ? "translateY(0)" : "translateY(12px)",
    transition: `opacity 0.45s ${d}s, transform 0.45s ${d}s`,
  });
  const vm = { ...model, isMobile, onNav, onNewTx, anim, extraRecs, onboardingData };

  // Presença = "tem conteúdo" (nunca "o elemento existe"): bloco sem conteúdo não reserva célula, coluna nem vão.
  // Slot explícito (inclusive `null`) vence; sem slot valem os cards, cada um com o próprio `hasContent`.
  const invoices = "invoices" in slots
    ? slots.invoices
    : model.invoices.hasContent ? <div data-testid="invoices-slot"><InvoicesCard vm={vm} /></div> : null;
  const upcoming = "upcoming" in slots ? slots.upcoming : upcomingData.hasContent ? <UpcomingCard vm={vm} upcoming={upcomingData} /> : null;
  const nodes = {
    rhythm: <RhythmSection vm={vm} />,
    where: <WhereItWentSection vm={vm} />,
    recent: <RecentTransactionsSection vm={vm} />,
    invoices,
    upcoming,
  };
  const present = Object.keys(nodes).filter((k) => nodes[k]);
  const g = gridStyles(band, present);
  const delay = { rhythm: 0.14, where: 0.14, invoices: 0.16, recent: 0.18, upcoming: 0.18 };
  const cell = (k) => (nodes[k] ? <Cell key={k} k={k} g={g} style={anim(delay[k])}>{nodes[k]}</Cell> : null);
  const order = cellOrder(band);

  if (model.showEmptyState) return <DashboardEmptyState vm={vm} />;

  return (
    <div data-testid="dashboard-page" data-layout={band} ref={pageRef} style={{ display: "flex", flexDirection: "column", gap: 20, position: "relative", minWidth: 0 }}>
      {/* Bloco sem conteúdo (seção que devolve null) não ocupa vão na grade. */}
      <style>{"[data-dash-cell]:empty{display:none!important}"}</style>
      <OverviewHeader vm={vm} />

      <DashboardAlerts vm={vm} />

      <div style={{ ...anim(0.06), position: "relative", zIndex: 1 }}>
        <MainCard vm={vm} />
      </div>

      <div data-dash-grid style={g.root}>
        {band === "two" ? (
          <>
            <div data-dash-col="main" style={g.col}>{order.main.map(cell)}</div>
            <div data-dash-col="side" style={g.col}>{order.side.map(cell)}</div>
          </>
        ) : (
          order.map(cell)
        )}
      </div>
    </div>
  );
}

/** Lugar de um bloco na grade (nível do módulo: nunca definido dentro de outro componente). */
function Cell({ k, g, style, children }) {
  return (
    <div data-dash-cell={k} style={{ ...g.cell(k), ...style }}>
      {children}
    </div>
  );
}

/** Faixa de layout pela largura da ÁREA DE CONTEÚDO: mede o elemento e acompanha o redimensionamento. */
function useContentBand() {
  const [el, setEl] = useState(null); // ref por callback: a página pode trocar de "vazia" para "com dados"
  const [band, setBand] = useState(() => bandForWidth(typeof window === "undefined" ? 1200 : window.innerWidth));
  useLayoutEffect(() => {
    if (!el) return undefined;
    const measure = () => {
      const w = Math.round(el.clientWidth);
      if (w > 0) setBand(bandForWidth(w));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, band];
}
