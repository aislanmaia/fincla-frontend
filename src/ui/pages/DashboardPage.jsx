import React, { useLayoutEffect, useState } from "react";
import { bandForWidth, gridStyles } from "../features/dashboard/dashboardLayout.js";
import { useDashboardModel } from "../features/dashboard/useDashboardModel.js";
import { DashboardAlerts } from "../features/dashboard/DashboardAlerts.jsx";
import { MainCard } from "../features/dashboard/MainCard.jsx";
import { OverviewHeader } from "../features/dashboard/OverviewHeader.jsx";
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
  /** Lugares reservados na grade: `{ invoices, upcoming }` (nós React). Sem eles valem as seções padrão. */
  slots = {},
}) {
  const { mounted, isMobile } = stateCtrl;
  const [pageRef, band] = useContentBand();
  const model = useDashboardModel({ organizationId, declaredMonthlyIncome, transactionsRefreshToken });
  const anim = (d = 0) => ({
    opacity: mounted ? 1 : 0,
    transform: mounted ? "translateY(0)" : "translateY(12px)",
    transition: `opacity 0.45s ${d}s, transform 0.45s ${d}s`,
  });
  const vm = { ...model, isMobile, onNav, onNewTx, anim, extraRecs, onboardingData };

  // Slot `null` = o card não tem o que mostrar: o bloco sai da grade (sem célula, sem vão). `undefined` = seção padrão.
  const invoices = "invoices" in slots ? slots.invoices : <InvoicesSection vm={vm} />;
  const upcoming = "upcoming" in slots ? slots.upcoming : <UpcomingSection vm={vm} />;
  const g = gridStyles(band, ["rhythm", "recent", "where", ...(invoices ? ["invoices"] : []), ...(upcoming ? ["upcoming"] : [])]);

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
        <div data-dash-col="main" style={g.col}>
          <Cell k="rhythm" g={g} style={anim(0.14)}><RhythmSection vm={vm} /></Cell>
          <Cell k="recent" g={g} style={anim(0.18)}><RecentTransactionsSection vm={vm} /></Cell>
        </div>
        <div data-dash-col="side" style={g.col}>
          <Cell k="where" g={g} style={anim(0.14)}><WhereItWentSection vm={vm} /></Cell>
          {invoices ? <Cell k="invoices" g={g} style={anim(0.16)}>{invoices}</Cell> : null}
          {upcoming ? <Cell k="upcoming" g={g} style={anim(0.18)}>{upcoming}</Cell> : null}
        </div>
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
