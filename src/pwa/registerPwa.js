import { registerSW } from "virtual:pwa-register";

import { updateStore } from "./updateStore.js";

const CHECK_EVERY_MS = 60 * 60 * 1000;

/**
 * Registra o service worker (só chamado fora do admin e fora do dev — ver main.jsx). Modo "prompt": a versão
 * nova só entra quando a pessoa toca em "Atualizar". Apps instalados ficam abertos por dias, então
 * procuramos versão nova a cada hora e ao voltar para a aba.
 */
export function registerPwa() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      updateStore.setWaiting(() => updateSW(true));
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => { if (navigator.onLine !== false) registration.update().catch(() => {}); };
      setInterval(check, CHECK_EVERY_MS);
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
    },
  });
}
