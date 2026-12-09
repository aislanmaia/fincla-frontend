/**
 * Guarda o `beforeinstallprompt` (Chromium) para o botão "Instalar" do Mais. Capturar cedo e chamar
 * `preventDefault()` evita a mini-barra automática do Chrome. Sem props globais: subscribe/get.
 */
let deferred = null;
let started = false;
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());

function onBeforeInstall(event) {
  event.preventDefault();
  deferred = event;
  emit();
}
function onInstalled() {
  deferred = null;
  emit();
}

/** Idempotente. Chamar uma vez, o mais cedo possível (main.jsx, só fora do admin). */
export function startInstallPromptCapture() {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("beforeinstallprompt", onBeforeInstall);
  window.addEventListener("appinstalled", onInstalled);
}

export const getInstallPrompt = () => deferred;
export const hasInstallPrompt = () => deferred !== null;

export function subscribeInstallPrompt(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Abre o diálogo nativo. O evento só serve uma vez, então é descartado — mas só DEPOIS da escolha:
 * notificar antes faria a linha "Instalar" sumir e a folha reanimar atrás do diálogo do navegador.
 */
export async function promptInstall() {
  const event = deferred;
  if (!event) return { outcome: "unavailable" };
  let outcome = "dismissed";
  try {
    await event.prompt();
    outcome = (await event.userChoice)?.outcome ?? "dismissed";
  } catch {
    outcome = "dismissed";
  }
  if (deferred === event) { deferred = null; emit(); }
  return { outcome };
}

/** Só para testes. */
export function resetInstallPromptForTests() {
  if (typeof window !== "undefined" && started) {
    window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    window.removeEventListener("appinstalled", onInstalled);
  }
  started = false;
  deferred = null;
  listeners.clear();
}
