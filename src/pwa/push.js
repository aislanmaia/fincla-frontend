import { getPushBadge, getPushConfig, registerPushSubscription, removePushSubscription } from "../api/push";
import { isIos, isStandalone } from "./platform.js";

/**
 * Avisos de fatura (Web Push). Tudo recebe o ambiente/dependências por argumento (com padrão real),
 * para testar sem navegador.
 */

/** Lê o que o navegador informa. */
export function readPushEnvironment() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return {};
  return {
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    displayModeStandalone: typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches,
    navStandalone: navigator.standalone === true,
    hasServiceWorker: "serviceWorker" in navigator,
    hasPushManager: "PushManager" in window,
    hasNotification: "Notification" in window,
    permission: "Notification" in window ? Notification.permission : "default",
  };
}

/** `"unsupported"` | `"ios-needs-install"` | `"denied"` | `"available"`. */
export function getPushSupport(env = readPushEnvironment()) {
  const installed = isStandalone(env);
  // No iPhone o push só existe no app instalado na tela inicial.
  if (isIos(env) && !installed) return "ios-needs-install";
  if (!env.hasServiceWorker || !env.hasPushManager || !env.hasNotification) return "unsupported";
  if (env.permission === "denied") return "denied";
  return "available";
}

/** base64url → Uint8Array (formato do `applicationServerKey`). */
export function urlBase64ToUint8Array(value) {
  const padded = `${value}${"=".repeat((4 - (value.length % 4)) % 4)}`.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

/**
 * A assinatura foi feita com a chave VAPID atual? Sem `options.applicationServerKey` (navegador não informa)
 * não há como comparar: tratamos como igual para não derrubar assinaturas boas.
 */
export function subscriptionMatchesKey(subscription, vapidPublicKey) {
  const current = subscription?.options?.applicationServerKey;
  if (!current || !vapidPublicKey) return true;
  const view = ArrayBuffer.isView(current) ? new Uint8Array(current.buffer, current.byteOffset, current.byteLength) : new Uint8Array(current);
  const b = urlBase64ToUint8Array(vapidPublicKey);
  return view.length === b.length && view.every((v, i) => v === b[i]);
}

function bufferToBase64Url(buffer) {
  if (!buffer) return "";
  let bin = "";
  new Uint8Array(buffer).forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Corpo do POST a partir de uma PushSubscription. */
export function toSubscriptionPayload(subscription, userAgent = "") {
  const json = typeof subscription.toJSON === "function" ? subscription.toJSON() : {};
  const keys = json.keys ?? {};
  return {
    endpoint: subscription.endpoint,
    keys: {
      p256dh: keys.p256dh ?? bufferToBase64Url(subscription.getKey?.("p256dh")),
      auth: keys.auth ?? bufferToBase64Url(subscription.getKey?.("auth")),
    },
    user_agent: userAgent,
  };
}

const realDeps = () => ({
  env: readPushEnvironment(),
  api: { getPushConfig, registerPushSubscription, removePushSubscription, getPushBadge },
  getRegistration: () => navigator.serviceWorker.ready,
  requestPermission: () => Notification.requestPermission(),
  setBadge: async (count) => {
    if (count > 0 && navigator.setAppBadge) await navigator.setAppBadge(count);
    else if (navigator.clearAppBadge) await navigator.clearAppBadge();
  },
  getToken: () => localStorage.getItem("auth_token"),
});

/** A assinatura deste aparelho (ou null). Nunca lança. */
export async function getCurrentSubscription(deps = realDeps()) {
  try {
    if (getPushSupport(deps.env) === "unsupported") return null;
    const registration = await deps.getRegistration();
    return (await registration.pushManager.getSubscription()) ?? null;
  } catch {
    return null;
  }
}

/**
 * Liga os avisos neste aparelho. Chamar SÓ a partir de um toque (a permissão exige gesto), então NENHUMA
 * chamada de rede vem antes de `requestPermission()`: passe a `config` já buscada; sem ela, buscamos depois da permissão.
 * Resultado: `{status: "subscribed"}` | `{status: "denied"|"dismissed"}` | `{status: "unsupported"|"disabled"|"error"}`.
 */
export async function subscribe(config = null, deps = realDeps()) {
  try {
    const support = getPushSupport(deps.env);
    if (support === "denied") return { status: "denied" };
    if (support !== "available") return { status: "unsupported" };
    if (config && (!config.enabled || !config.vapid_public_key)) return { status: "disabled" };
    const permission = await deps.requestPermission();
    if (permission !== "granted") return { status: permission === "denied" ? "denied" : "dismissed" };
    const effective = config ?? (await deps.api.getPushConfig());
    if (!effective.enabled || !effective.vapid_public_key) return { status: "disabled" };
    const registration = await deps.getRegistration();
    let subscription = await registration.pushManager.getSubscription();
    // Chave VAPID trocada no servidor: a assinatura velha não recebe mais nada; refaz.
    if (subscription && !subscriptionMatchesKey(subscription, effective.vapid_public_key)) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ??= await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(effective.vapid_public_key),
    });
    await deps.api.registerPushSubscription(toSubscriptionPayload(subscription, deps.env.userAgent ?? ""));
    refreshBadge(deps).catch(() => {});
    return { status: "subscribed" };
  } catch {
    return { status: "error" };
  }
}

/** Desliga os avisos neste aparelho. `token` opcional (logout). Nunca lança; `true` se não sobrou assinatura. */
export async function unsubscribe(deps = realDeps(), { token } = {}) {
  try {
    const registration = await deps.getRegistration();
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) return true;
    let ok = true;
    try {
      await deps.api.removePushSubscription(subscription.endpoint, { token });
    } catch {
      ok = false;
    }
    try {
      await subscription.unsubscribe();
    } catch {
      ok = false;
    }
    return ok;
  } catch {
    return false;
  }
}

/** Logout: sai da conta sem esperar. Lê o token já, porque o logout o apaga em seguida. Nunca lança. */
export function teardownPushOnLogout(deps) {
  try {
    const d = deps ?? realDeps();
    if (getPushSupport(d.env) === "unsupported") return Promise.resolve();
    const token = d.getToken();
    return Promise.all([unsubscribe(d, { token }), Promise.resolve(d.setBadge(0)).catch(() => {})]).then(() => undefined, () => undefined);
  } catch {
    return Promise.resolve();
  }
}

async function refreshBadge(deps) {
  const { count } = await deps.api.getPushBadge();
  await deps.setBadge(count);
}

/**
 * Ao abrir o app logado: se já há assinatura e permissão concedida, reenvia ao backend (vincula ao usuário
 * atual) e atualiza o selo. Sem assinatura ou com o backend desligado, não faz nada. Nunca lança.
 */
export async function syncOnStart(deps = realDeps()) {
  try {
    if (getPushSupport(deps.env) !== "available" || deps.env.permission !== "granted") return false;
    const registration = await deps.getRegistration();
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) return false;
    const config = await deps.api.getPushConfig();
    if (!config.enabled) return false;
    // Chave VAPID trocada: sem toque não dá para reassinar. Remove a velha (backend + navegador); a pessoa religa na tela.
    if (!subscriptionMatchesKey(subscription, config.vapid_public_key)) {
      await deps.api.removePushSubscription(subscription.endpoint).catch(() => {});
      await subscription.unsubscribe().catch(() => {});
      return false;
    }
    await deps.api.registerPushSubscription(toSubscriptionPayload(subscription, deps.env.userAgent ?? ""));
    await refreshBadge(deps);
    return true;
  } catch {
    return false;
  }
}

/** Dispara `syncOnStart` no máximo 1x a cada `minIntervalMs` (padrão 10 min) quando `force` é falso. */
export function createSyncThrottle(run, { minIntervalMs = 10 * 60 * 1000, now = Date.now } = {}) {
  let last = -Infinity;
  return (force = false) => {
    const t = now();
    if (!force && t - last < minIntervalMs) return Promise.resolve(false);
    last = t;
    return run();
  };
}
