/**
 * Detecção de plataforma para o convite "Instalar o Fincla". Função pura: recebe o que o navegador
 * informa (userAgent, maxTouchPoints, flags de standalone) e devolve a decisão — nada de ler `window` aqui.
 */

const IOS_DEVICE = /iPhone|iPad|iPod/;
/**
 * Limites conhecidos (heurística por userAgent, sem como ser exata):
 * - SFSafariViewController aberto por WhatsApp/Telegram etc. se parece com o Safari, mas não tem
 *   "Adicionar à Tela de Início" — o convite aparece e o passo falha.
 * - iOS < 16.4: só o Safari instala; Chrome/Firefox/Edge do iOS antigo não têm o item no menu.
 */
/** Webviews de apps e o app do Google (GSA): não instalam nada. */
const IOS_IN_APP = /FBAN|FBAV|Instagram|Line\/|GSA\//;
/** Navegadores de iOS que NÃO são o Safari (têm o próprio menu de compartilhar). */
const IOS_OTHER_BROWSER = /CriOS|FxiOS|EdgiOS|OPiOS/;
/** O Safari de verdade traz "Version/x ... Safari/y"; webviews de apps (TikTok, LinkedIn, X...) não. */
const IOS_SAFARI_TOKEN = /Version\/[\d.]+.*Safari\//;

/** iPadOS 13+ se apresenta como Mac; a diferença para um Mac de verdade é a tela de toque. */
export function isIos({ userAgent = "", maxTouchPoints = 0 } = {}) {
  if (IOS_DEVICE.test(userAgent)) return true;
  return /Macintosh/.test(userAgent) && maxTouchPoints > 1;
}

export function isIosInApp({ userAgent = "" } = {}) {
  return IOS_IN_APP.test(userAgent);
}

export function isIosSafari({ userAgent = "", maxTouchPoints = 0 } = {}) {
  return isIos({ userAgent, maxTouchPoints }) && !IOS_IN_APP.test(userAgent) && !IOS_OTHER_BROWSER.test(userAgent) && IOS_SAFARI_TOKEN.test(userAgent);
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
 * - `"ios-browser"`: Chrome/Firefox/Edge do iOS — mesmo passo a passo, "no menu do navegador".
 * - `"none"`: nada a oferecer (ex.: Firefox no Android, webviews de apps, desktop sem prompt).
 */
export function getInstallSupport({ userAgent = "", maxTouchPoints = 0, displayModeStandalone = false, navStandalone = false, hasPrompt = false } = {}) {
  if (isStandalone({ displayModeStandalone, navStandalone })) return "standalone";
  if (isIos({ userAgent, maxTouchPoints })) {
    if (isIosInApp({ userAgent })) return "none";
    if (IOS_OTHER_BROWSER.test(userAgent)) return "ios-browser";
    // Sem o token do Safari = webview de app (TikTok, LinkedIn...): não há "Adicionar à Tela de Início".
    return isIosSafari({ userAgent, maxTouchPoints }) ? "ios" : "none";
  }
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
