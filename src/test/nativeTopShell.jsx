import React from "react";

import { MobileTopBar } from "../ui/layouts/MobileTopBar.jsx";
import { MobileChromeContext, resolveMobileTop, useMobileChromeStore } from "../ui/layouts/mobileChrome.js";

/**
 * Faz o papel do shell do celular (`App`) nos testes de tela: desenha o `MobileTopBar` com o que a tela
 * registrar (título, voltar, "⋯") e entrega `goTo` ao voltar. `config` = o que a rota dá por padrão.
 */
export function NativeTopShell({ config, goTo, children }) {
  const chrome = useMobileChromeStore();
  return (
    <MobileChromeContext.Provider value={chrome.api}>
      <MobileTopBar config={resolveMobileTop(config, chrome.top, goTo)} scrollEl={chrome.scroller ?? null} menuActions={chrome.menu} selection={chrome.selection} />
      {children}
    </MobileChromeContext.Provider>
  );
}
