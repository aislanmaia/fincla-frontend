import React, { useSyncExternalStore } from "react";

import { BottomSheet } from "../ui/components/BottomSheet.jsx";
import { RADIUS, SPACE, T } from "../ui/tokens";
import { G, TYPE } from "../ui/typography";
import { hasInstallPrompt, promptInstall, subscribeInstallPrompt } from "./installPrompt.js";
import { getInstallSupport, readInstallEnvironment } from "./platform.js";

/** `"prompt"` | `"ios"` | `"ios-browser"` | `"none"` | `"standalone"` — reage ao `beforeinstallprompt` e ao `appinstalled`. */
export function useInstallSupport() {
  const hasPrompt = useSyncExternalStore(subscribeInstallPrompt, hasInstallPrompt, () => false);
  return getInstallSupport({ ...readInstallEnvironment(), hasPrompt });
}

/** Ícone "Compartilhar" do iOS: quadrado aberto com seta para cima. */
function ShareIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ verticalAlign: "-3px", margin: "0 2px" }}>
      <path d="M12 15V3M8 7l4-4 4 4" />
      <path d="M7 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1" />
    </svg>
  );
}

const TEXT = { ...G, fontSize: 16, lineHeight: 1.5, color: T.ink };

function Steps({ browser }) {
  const step = (n, content) => (
    <li style={{ display: "flex", gap: SPACE[12], alignItems: "flex-start", padding: `${SPACE[8]}px 0` }}>
      <span aria-hidden="true" style={{ ...G, flex: "none", width: 28, height: 28, borderRadius: RADIUS.pill, background: T.grayLight, color: T.ink, fontSize: 14, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>{n}</span>
      <span style={TEXT}>{content}</span>
    </li>
  );
  return (
    <>
      <ol style={{ listStyle: "none", margin: `${SPACE[8]}px 0 0`, padding: 0 }}>
        {step(1, <>Toque em Compartilhar <ShareIcon /> {browser ? "no menu do navegador" : "na barra do Safari"}</>)}
        {step(2, "Escolha “Adicionar à Tela de Início”")}
        {step(3, "Se aparecer “Abrir como App Web”, deixe ligado")}
        {step(4, "Toque em “Adicionar”")}
      </ol>
      <p style={{ ...G, fontSize: 14, lineHeight: 1.5, color: T.inkMid, margin: `${SPACE[12]}px 0 0` }}>
        Depois de instalar, abra o Fincla pela tela inicial e entre na sua conta uma vez.
      </p>
    </>
  );
}

/** Folha "Instalar o Fincla". `support`: `"prompt"` (Android/Chromium), `"ios"` ou `"ios-browser"`. */
export function InstallSheet({ support, onClose }) {
  return (
    <BottomSheet native title="Instalar o Fincla" testIdPrefix="install-sheet" trapFocus onClose={onClose}>
      {support === "ios" || support === "ios-browser" ? (
        <Steps browser={support === "ios-browser"} />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: SPACE[16], marginTop: SPACE[8] }}>
          <p style={{ ...TEXT, margin: 0 }}>Abre direto da tela inicial, em tela cheia, sem a barra do navegador.</p>
          <button type="button" onClick={async () => { await promptInstall(); onClose(); }}
            style={{ ...G, ...TYPE.buttonMobile, minHeight: 48, border: "none", borderRadius: RADIUS.chip, background: T.ink, color: T.surface, cursor: "pointer" }}>
            Instalar
          </button>
        </div>
      )}
    </BottomSheet>
  );
}
