import { watchRegistration } from "./swLifecycle.js";
import { updateStore } from "./updateStore.js";

const CHECK_EVERY_MS = 60 * 60 * 1000;

async function register() {
  const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  watchRegistration({ container: navigator.serviceWorker, registration, store: updateStore, reload: () => window.location.reload() });
  // Apps instalados ficam abertos por dias: procura versão nova a cada hora e ao voltar para a aba.
  const check = () => { if (navigator.onLine !== false) registration.update().catch(() => {}); };
  setInterval(check, CHECK_EVERY_MS);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
}

/**
 * Registra o service worker DEPOIS do `load`, para não competir com os chunks da primeira visita
 * (dados móveis). Só chamado fora do admin e fora do dev — ver main.jsx.
 */
export function registerPwa() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  const go = () => { register().catch(() => {}); };
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
}
