import React, { useEffect } from "react";
import { AnimStyles } from "../animations";
import { FinclaPageContext } from "../routing/finclaPageContext.jsx";
import { T } from "../tokens";
import { G } from "../typography";
import { DashboardPage } from "../pages/DashboardPage.jsx";
import { Sidebar } from "./Sidebar.jsx";
import { Topbar } from "./Topbar.jsx";
import { BottomTabBar } from "./BottomTabBar.jsx";
import { MobileTopBar } from "./MobileTopBar.jsx";
import { mobileTopConfig } from "./mobileRoutes.js";
import { mainScrollStyle } from "./mainScroll.js";
import { markBootHandoff } from "./bootRoute.js";
import { FirstStepsSlot } from "../features/onboarding/FirstStepsSlot.jsx";
import { readStoredActiveOrg } from "../features/dashboard/dashboardShape.js";
import { ClientViewBand, bandOverlap } from "../features/clientView/ClientViewBand.jsx";
import { viewedClientStore } from "../features/clientView/viewedClientStore.js";

const noop = () => {};

/**
 * A casca do app (sidebar e barra global) com o esqueleto da Visão Geral, nas mesmas medidas finais, enquanto a
 * sessão ainda carrega (usuário, organizações, moeda base). Só para a Visão Geral: no lugar da tela
 * "Carregando sua sessão" e do branco inicial. Não sabe quem é a pessoa (sem nome, sem avatar) e não navega.
 */
export function DashboardBootShell({ isMobile }) {
  // Quando ela sair, o app que a substitui não repete o fade de entrada da página.
  useEffect(() => {
    markBootHandoff();
  }, []);
  // Recarga na visão do cliente: nada pode ser lançado e os "Primeiros passos" (da conta pessoal) não existem.
  const viewedClient = viewedClientStore.read();
  const viewingClient = Boolean(viewedClient);
  return (
    <>
      <AnimStyles />
      <FinclaPageContext.Provider value={{ pages: {}, user: null }}>
        <div data-testid="dashboard-boot-shell" style={{ ...G, display: "flex", flexDirection: "column", height: "100dvh", background: T.bg, overflow: "hidden" }}>
          {viewingClient ? <ClientViewBand isMobile={isMobile} fallbackClient={viewedClient} /> : null}
          <div style={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>
          {isMobile ? null : <Sidebar page="dashboard" onNav={noop} user={null} />}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", ...bandOverlap(viewingClient && isMobile) }}>
            {isMobile ? <MobileTopBar config={mobileTopConfig("/")} scrollEl={null} /> : <Topbar onNew={noop} onNav={noop} page="dashboard" user={null} newDisabled={viewingClient} />}
            <div className="fincla-scroll" style={mainScrollStyle({ selfScrolling: false, ledger: false, fillsHeight: false, isMobile, mobileTop: isMobile ? "large" : null })}>
              {/* O lugar do "Primeiros passos" da última visita (mesma altura guardada que o app reserva): a página não desce quando o app assume. */}
              {viewingClient ? null : <FirstStepsSlot organizationId={readStoredActiveOrg()} activeSegment="dashboard" onboardingData={null} dismissed={false} probe={{ loaded: false }} />}
              <DashboardPage
                onNav={noop}
                stateCtrl={{ mounted: true, isMobile }}
                dataMode="live"
                organizationId={null}
                sessionSettled={false}
                onNewTx={noop}
              />
            </div>
            {isMobile ? <BottomTabBar page="dashboard" onNav={noop} onNew={noop} user={null} newDisabled={viewingClient} /> : null}
          </div>
          </div>
        </div>
      </FinclaPageContext.Provider>
    </>
  );
}
