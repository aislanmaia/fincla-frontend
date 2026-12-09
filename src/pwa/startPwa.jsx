import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { createSyncThrottle, syncOnStart } from "./push.js";
import { registerPwa } from "./registerPwa.js";
import { UpdatePrompt } from "./UpdatePrompt.jsx";

/** Registra o service worker e monta o aviso de versão nova num root próprio (fora do App). */
export function startPwa() {
  const container = document.createElement("div");
  container.id = "pwa-root";
  document.body.appendChild(container);
  createRoot(container).render(<StrictMode><UpdatePrompt /></StrictMode>);
  registerPwa();
  startPushSync();
}

/** Revincula o aparelho ao usuário logado e atualiza o selo: ao entrar na conta e ao voltar o foco (no máx. 1x/10 min). */
function startPushSync() {
  const sync = createSyncThrottle(() => syncOnStart());
  const loggedIn = () => Boolean(localStorage.getItem("auth_token"));
  window.addEventListener("fincla:session-ready", () => { sync(true).catch(() => {}); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && loggedIn()) sync(false).catch(() => {});
  });
}
