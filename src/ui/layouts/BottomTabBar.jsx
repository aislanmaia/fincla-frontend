import React, { useState } from "react";
import { ChevronRight, Download, LogOut, Plus } from "lucide-react";

import { InstallSheet, useInstallSupport } from "../../pwa/InstallSheet.jsx";
import { BottomSheet } from "../components/BottomSheet.jsx";
import { useClientView } from "../features/clientView/clientViewContext.js";
import { AccountAreaSwitcher } from "../features/consultant/AccountAreaSwitcher.jsx";
import { CONTROL_H, RADIUS, SPACE, T } from "../tokens";
import { G, TYPE } from "../typography";
import { SAFE_LEFT, SAFE_RIGHT } from "./safeArea.js";
import { SIDEBAR_NAV } from "./Sidebar.jsx";

/** Barra de baixo do celular (final-topo-celular, decisões 8 e 12): 76 px, cinco colunas, o "+" no centro. */
export const BOTTOM_BAR_HEIGHT = 76;

const TAB_IDS = ["dashboard", "transactions", "planning"];
const TAB_LABEL = { dashboard: "Início", transactions: "Transações", planning: "Planejar" };
const ITEMS = SIDEBAR_NAV.filter((i) => i.id);
const MORE_ITEMS = ITEMS.filter((i) => !TAB_IDS.includes(i.id));
const iconOf = (id) => ITEMS.find((i) => i.id === id).Icon;

function Tab({ id, page, onNav }) {
  const Icon = iconOf(id);
  const current = page === id;
  return (
    <button type="button" aria-current={current ? "page" : undefined} onClick={() => onNav(id)}
      style={{ ...G, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, minHeight: 48, minWidth: 44, padding: 0, border: "none", background: "transparent", cursor: "pointer", fontSize: 11, fontWeight: current ? 600 : 400, color: current ? T.ink : "#646E7C" }}>
      <Icon size={22} strokeWidth={2} aria-hidden="true" />
      {TAB_LABEL[id]}
    </button>
  );
}

function MoreTab({ current, onOpen }) {
  return (
    <button type="button" aria-current={current ? "page" : undefined} aria-haspopup="dialog" onClick={onOpen}
      style={{ ...G, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, minHeight: 48, minWidth: 44, padding: 0, border: "none", background: "transparent", cursor: "pointer", fontSize: 11, fontWeight: current ? 600 : 400, color: current ? T.ink : "#646E7C" }}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M4 7h16M4 12h16M4 17h16" />
      </svg>
      Mais
    </button>
  );
}

function MoreSheet({ page, user, hasPersonalArea, onNav, onClose }) {
  const { isClientView } = useClientView();
  // Na visão do cliente o Perfil não existe (nem o do cliente, nem o atalho para o do consultor).
  const items = isClientView ? MORE_ITEMS.filter((i) => i.id !== "profile") : MORE_ITEMS;
  const go = (id) => { onClose(); onNav(id); };
  const installSupport = useInstallSupport();
  const canInstall = !isClientView && (installSupport === "prompt" || installSupport === "ios" || installSupport === "ios-browser");
  const [installOpen, setInstallOpen] = useState(false);
  // A folha de instalar substitui a do Mais (uma só camada com foco preso); fechar volta ao app.
  if (installOpen && canInstall) return <InstallSheet support={installSupport} onClose={onClose} />;
  return (
    <BottomSheet native title="Mais" testIdPrefix="more-sheet" trapFocus onClose={onClose}>
      <ul style={{ listStyle: "none", margin: "8px 0 0", padding: 0 }}>
        {items.map(({ id, label, Icon }) => (
          <li key={id} style={{ borderTop: `1px solid ${T.grayLight}` }}>
            <button type="button" data-testid="more-item" aria-current={page === id ? "page" : undefined} onClick={() => go(id)}
              style={{ ...G, display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 52, padding: 0, border: "none", background: "none", cursor: "pointer", fontSize: 16, fontWeight: page === id ? 600 : 400, color: T.ink, textAlign: "left" }}>
              <Icon size={20} color={T.inkMid} aria-hidden="true" />
              <span style={{ flex: 1 }}>{label}</span>
              <ChevronRight size={16} color={T.inkLight} aria-hidden="true" />
            </button>
          </li>
        ))}
        {canInstall ? (
          <li style={{ borderTop: `1px solid ${T.grayLight}` }}>
            <button type="button" data-testid="more-install" onClick={() => setInstallOpen(true)}
              style={{ ...G, display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 52, padding: 0, border: "none", background: "none", cursor: "pointer", fontSize: 16, color: T.ink, textAlign: "left" }}>
              <Download size={20} color={T.inkMid} aria-hidden="true" />
              <span style={{ flex: 1 }}>Instalar o Fincla</span>
              <ChevronRight size={16} color={T.inkLight} aria-hidden="true" />
            </button>
          </li>
        ) : null}
      </ul>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
        <AccountAreaSwitcher current="personal" user={user} hasPersonalArea={hasPersonalArea} onNavigate={onClose} />
        <button type="button" onClick={() => go("__logout__")}
          style={{ ...G, display: "flex", alignItems: "center", gap: 12, minHeight: 52, padding: 0, border: "none", background: "none", cursor: "pointer", fontSize: 16, color: T.red }}>
          <LogOut size={20} aria-hidden="true" />
          Sair da conta
        </button>
      </div>
    </BottomSheet>
  );
}

const BAR_BASE = { position: "relative", flex: "none", zIndex: 40, boxSizing: "border-box", borderTop: `1px solid ${T.border}` };

/**
 * `selectionActions` (modo de seleção): a barra dá lugar às ações da seleção, `[{ key, label, onRun, danger? }]`.
 */
export function BottomTabBar({ page, onNav, onNew, user = null, hasPersonalArea, selectionActions = null, newDisabled = false }) {
  const [moreOpen, setMoreOpen] = useState(false);
  if (selectionActions?.length && selectionActions.some((a) => a.size === "xl")) {
    // Grade 2x2 de botões altos (Cartões, EC.20): barra pad 12 16 28, botão 48, raio chip, texto TYPE.buttonMobile.
    return (
      <div data-testid="selection-actions" data-layout="grid" style={{ ...BAR_BASE, background: T.surface, display: "grid", gridTemplateColumns: "1fr 1fr", gap: SPACE[8], padding: `${SPACE[12]}px ${SPACE[16]}px`, paddingLeft: `calc(${SPACE[16]}px + ${SAFE_LEFT})`, paddingRight: `calc(${SPACE[16]}px + ${SAFE_RIGHT})`, paddingBottom: `max(${SPACE[28]}px, env(safe-area-inset-bottom, 0px))` }}>
        {selectionActions.map((a) => (
          <button key={a.key} type="button" onClick={a.onRun} disabled={a.disabled}
            style={{ ...G, ...TYPE.buttonMobile, opacity: a.disabled ? 0.48 : 1, cursor: a.disabled ? "not-allowed" : "pointer", height: CONTROL_H.xl, padding: `0 ${SPACE[8]}px`, boxSizing: "border-box", border: `1px solid ${a.danger ? T.redBorder : T.border}`, borderRadius: RADIUS.chip, background: T.surface, color: a.danger ? T.redDeep : T.ink, textAlign: "center" }}>
            {a.label}
          </button>
        ))}
      </div>
    );
  }
  if (selectionActions?.length) {
    return (
      <div data-testid="selection-actions" style={{ ...BAR_BASE, background: "#fff", padding: "12px 16px", paddingLeft: `calc(16px + ${SAFE_LEFT})`, paddingRight: `calc(16px + ${SAFE_RIGHT})`, paddingBottom: "max(22px, env(safe-area-inset-bottom, 0px))", display: "flex", gap: 8 }}>
        {selectionActions.map((a) => (
          <button key={a.key} type="button" onClick={a.onRun}
            style={{ ...G, flex: 1, height: 44, border: `1px solid ${a.danger ? T.red : T.border}`, borderRadius: 10, background: "#fff", fontSize: 14, fontWeight: 600, color: a.danger ? T.red : T.ink, cursor: "pointer" }}>
            {a.label}
          </button>
        ))}
      </div>
    );
  }
  return (
    <>
      <nav aria-label="Navegação principal" data-testid="bottom-tab-bar"
        style={{ ...BAR_BASE, minHeight: BOTTOM_BAR_HEIGHT, padding: "6px 8px", paddingLeft: `calc(8px + ${SAFE_LEFT})`, paddingRight: `calc(8px + ${SAFE_RIGHT})`, paddingBottom: "max(14px, env(safe-area-inset-bottom, 0px))", background: "rgba(255,255,255,0.96)", display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", alignItems: "center" }}>
        <Tab id="dashboard" page={page} onNav={onNav} />
        <Tab id="transactions" page={page} onNav={onNav} />
        <button type="button" aria-label="Nova transação" onClick={onNew} disabled={newDisabled}
          style={{ justifySelf: "center", width: 52, height: 52, border: "none", borderRadius: 16, background: T.ink, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: newDisabled ? "default" : "pointer", opacity: newDisabled ? 0.55 : 1 }}>
          <Plus size={24} strokeWidth={2.4} aria-hidden="true" />
        </button>
        <Tab id="planning" page={page} onNav={onNav} />
        <MoreTab current={MORE_ITEMS.some((i) => i.id === page)} onOpen={() => setMoreOpen(true)} />
      </nav>
      {moreOpen ? <MoreSheet page={page} user={user} hasPersonalArea={hasPersonalArea} onNav={onNav} onClose={() => setMoreOpen(false)} /> : null}
    </>
  );
}
