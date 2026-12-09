import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { listenForNotificationNavigation } from "./notificationNavigation.js";
import { createSyncThrottle, syncOnStart } from "./push.js";
import { registerPwa } from "./registerPwa.js";
import { isSessionReady } from "./sessionSignal.js";
import { UpdatePrompt } from "./UpdatePrompt.jsx";

/** Registra o service worker e monta o aviso de versão nova num root próprio (fora do App). */
export function startPwa() {
  const container = document.createElement("div");
  container.id = "pwa-root";
  document.body.appendChild(container);
  createRoot(container).render(<StrictMode><UpdatePrompt /></StrictMode>);
  registerPwa();
  startPushSync();
  if ("serviceWorker" in navigator) {
    // O roteador já está carregado (main.jsx o importa antes); sem recarregar a página.
    listenForNotificationNavigation(navigator.serviceWorker, async (url) => {
      const { finclaRouter } = await import("../ui/routing/finclaRouter.jsx");
      finclaRouter.history.push(url);
    });
  }
}

/** Revincula o aparelho ao usuário logado e atualiza o selo: ao entrar na conta e ao voltar o foco (no máx. 1x/10 min). */
function startPushSync() {
  const sync = createSyncThrottle(() => syncOnStart());
  const loggedIn = () => Boolean(localStorage.getItem("auth_token"));
  // Início a frio: o login pode ter terminado antes de este módulo carregar (o evento já passou).
  if (isSessionReady()) sync(true).catch(() => {});
  window.addEventListener("fincla:session-ready", () => { sync(true).catch(() => {}); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && loggedIn()) sync(false).catch(() => {});
  });
}
