/**
 * Detecção de plataforma para o convite "Instalar o Fincla". Função pura: recebe o que o navegador
 * informa (userAgent, maxTouchPoints, flags de standalone) e devolve a decisão — nada de ler `window` aqui.
 */

const IOS_DEVICE = /iPhone|iPad|iPod/;
/** Navegadores de iOS que NÃO são o Safari (têm o próprio menu) e webviews de apps. */
const IOS_NOT_SAFARI = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|Instagram|Line\/|MicroMessenger/;

/** iPadOS 13+ se apresenta como Mac; a diferença para um Mac de verdade é a tela de toque. */
export function isIos({ userAgent = "", maxTouchPoints = 0 } = {}) {
  if (IOS_DEVICE.test(userAgent)) return true;
  return /Macintosh/.test(userAgent) && maxTouchPoints > 1;
}

export function isIosSafari({ userAgent = "", maxTouchPoints = 0 } = {}) {
  return isIos({ userAgent, maxTouchPoints }) && !IOS_NOT_SAFARI.test(userAgent);
}

/** `displayModeStandalone`: resultado de `matchMedia('(display-mode: standalone)').matches`; `navStandalone`: `navigator.standalone` (iOS). */
export function isStandalone({ displayModeStandalone = false, navStandalone = false } = {}) {
  return Boolean(displayModeStandalone || navStandalone);
}

/**
 * Como o convite deve se comportar:
 * - `"standalone"`: já roda instalado — sem convite.
 * - `"prompt"`: o navegador entregou `beforeinstallprompt` — botão "Instalar".
 * - `"ios"`: Safari do iPhone/iPad — passo a passo manual.
 * - `"none"`: nada a oferecer (ex.: Firefox no Android, Chrome do iOS, desktop sem prompt).
 */
export function getInstallSupport({ userAgent = "", maxTouchPoints = 0, displayModeStandalone = false, navStandalone = false, hasPrompt = false } = {}) {
  if (isStandalone({ displayModeStandalone, navStandalone })) return "standalone";
  if (isIos({ userAgent, maxTouchPoints })) return isIosSafari({ userAgent, maxTouchPoints }) ? "ios" : "none";
  return hasPrompt ? "prompt" : "none";
}

/** Lê o ambiente real e delega à função pura. */
export function readInstallEnvironment() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return {};
  const displayModeStandalone = typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches;
  return {
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    displayModeStandalone,
    navStandalone: navigator.standalone === true,
  };
}
