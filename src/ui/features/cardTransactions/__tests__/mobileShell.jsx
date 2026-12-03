import { BottomTabBar } from "../../../layouts/BottomTabBar.jsx";
import { MobileTopBar } from "../../../layouts/MobileTopBar.jsx";
import { MobileChromeContext, resolveMobileTop, useMobileChromeStore } from "../../../layouts/mobileChrome.js";

/** Faz o papel do shell do celular (App): topo (com a seleção) e a barra de baixo (com as ações da seleção) sobre o registro real. */
export function MobileShell({ children }) {
  const chrome = useMobileChromeStore();
  const config = resolveMobileTop({ kind: "inner", title: "Cartões", back: null }, chrome.top, () => {});
  return (
    <MobileChromeContext.Provider value={chrome.api}>
      <MobileTopBar config={config} scrollEl={chrome.scroller ?? null} menuActions={chrome.menu} selection={chrome.selection} />
      {children}
      <BottomTabBar page="cards" onNav={() => {}} onNew={() => {}} selectionActions={chrome.selection?.actions} />
    </MobileChromeContext.Provider>
  );
}
