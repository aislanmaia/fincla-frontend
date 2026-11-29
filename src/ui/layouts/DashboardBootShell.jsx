import React, { useEffect } from "react";
import { AnimStyles } from "../animations";
import { FinclaPageContext } from "../routing/finclaPageContext.jsx";
import { T } from "../tokens";
import { G } from "../typography";
import { DashboardPage } from "../pages/DashboardPage.jsx";
import { Sidebar } from "./Sidebar.jsx";
import { Topbar } from "./Topbar.jsx";
import { mainScrollStyle } from "./mainScroll.js";
import { markBootHandoff } from "./bootRoute.js";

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
  return (
    <>
      <AnimStyles />
      <FinclaPageContext.Provider value={{ pages: {}, user: null }}>
        <div data-testid="dashboard-boot-shell" style={{ ...G, display: "flex", height: "100dvh", background: T.bg, overflow: "hidden" }}>
          <Sidebar page="dashboard" onNav={noop} isMobile={isMobile} open={false} onClose={noop} user={null} />
          <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
            <Topbar onNew={noop} isMobile={isMobile} onMenuOpen={noop} onNav={noop} page="dashboard" user={null} />
            <div className="fincla-scroll" style={mainScrollStyle({ selfScrolling: false, ledger: false, fillsHeight: false, isMobile })}>
              <DashboardPage
                onNav={noop}
                stateCtrl={{ mounted: true, isMobile }}
                dataMode="live"
                organizationId={null}
                sessionSettled={false}
                onNewTx={noop}
              />
            </div>
          </div>
        </div>
      </FinclaPageContext.Provider>
    </>
  );
}
