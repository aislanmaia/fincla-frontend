/**
 * Rótulo e suporte da entrada por biometria (passkey). Funções puras: recebem o que o navegador informa
 * (userAgent, maxTouchPoints) e devolvem a decisão — `readPasskeyEnvironment` é quem lê o `navigator`.
 */
import { isIos } from "../../../pwa/platform.js";

const ANDROID = /Android/i;
const MAC = /Macintosh/;
const WINDOWS = /Windows/;
const LINUX = /Linux|X11/;

/** Lado maior da tela (px CSS) a partir do qual um iPhone é da era do Face ID (X = 812); abaixo disso (SE, 8) é Touch ID. */
export const FACE_ID_MIN_SCREEN = 812;

/**
 * `"face-id"` (iPhone de tela grande) | `"ios-touch-id"` (iPhone SE/8) | `"apple-unknown"` (iPad, ou iOS sem tamanho de tela:
 * não dá para saber) | `"fingerprint"` (Android) | `"touch-id"` (Mac) | `"generic"`.
 * `screenMax` = maior lado de `screen.width/height` em px CSS; ausente ou 0 = desconhecido.
 */
export function getPasskeyKind({ userAgent = "", maxTouchPoints = 0, screenMax = 0 } = {}) {
  if (isIos({ userAgent, maxTouchPoints })) {
    if (!/iPhone|iPod/.test(userAgent) || !(screenMax > 0)) return "apple-unknown";
    return screenMax >= FACE_ID_MIN_SCREEN ? "face-id" : "ios-touch-id";
  }
  if (ANDROID.test(userAgent)) return "fingerprint";
  if (MAC.test(userAgent)) return "touch-id";
  return "generic";
}

const NAMES = { "face-id": "Face ID", "ios-touch-id": "Touch ID", "apple-unknown": "Face ID ou Touch ID", fingerprint: "digital", "touch-id": "biometria", generic: "biometria" };

/** Nome do método para o aparelho: "Face ID", "Touch ID", "Face ID ou Touch ID", "digital" ou "biometria". */
export function passkeyMethodName(env) {
  return NAMES[getPasskeyKind(env)];
}

const ARTICLES = { "face-id": "o", "ios-touch-id": "o", "apple-unknown": "o", fingerprint: "a", "touch-id": "a", generic: "a" };

/** "o Face ID", "o Touch ID", "o Face ID ou Touch ID", "a digital" ou "a biometria", para frases corridas. */
export function passkeyMethodPhrase(env) {
  return `${ARTICLES[getPasskeyKind(env)]} ${passkeyMethodName(env)}`;
}

/** Texto do botão de login: "Entrar com Face ID ou Touch ID". */
export function passkeyLoginLabel(env) {
  return `Entrar com ${passkeyMethodName(env)}`;
}

/** Nome do aparelho enviado ao cadastrar (o usuário reconhece na lista). */
export function passkeyDeviceName({ userAgent = "", maxTouchPoints = 0 } = {}) {
  if (/iPad/.test(userAgent)) return "iPad";
  if (/iPhone|iPod/.test(userAgent)) return "iPhone";
  if (ANDROID.test(userAgent)) return "Android";
  // iPadOS 13+ se apresenta como Mac, mas tem tela de toque.
  if (MAC.test(userAgent)) return maxTouchPoints > 1 ? "iPad" : "Mac";
  if (WINDOWS.test(userAgent)) return "Windows";
  if (LINUX.test(userAgent)) return "Linux";
  return null;
}

export function readPasskeyEnvironment() {
  if (typeof navigator === "undefined") return {};
  const screenMax = typeof screen === "undefined" ? 0 : Math.max(screen.width || 0, screen.height || 0);
  return { userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints ?? 0, screenMax };
}

/** O navegador fala WebAuthn (basta para o botão e o bloco do Perfil). */
export function hasWebAuthn() {
  return typeof window !== "undefined" && Boolean(window.PublicKeyCredential);
}

/** WebAuthn + autenticador do próprio aparelho (Face ID, digital, Windows Hello): condição do CONVITE. */
export async function hasPlatformAuthenticator() {
  if (!hasWebAuthn()) return false;
  const check = window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable;
  if (typeof check !== "function") return false;
  try {
    return (await check.call(window.PublicKeyCredential)) === true;
  } catch {
    return false;
  }
}

/** O usuário fechou o diálogo do sistema (ou a espera foi cancelada): não é erro. */
export function isPasskeyCancel(error) {
  return error?.name === "NotAllowedError" || error?.name === "AbortError";
}
