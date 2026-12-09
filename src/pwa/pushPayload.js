/**
 * Lógica pura do service worker de push (montagem da notificação e escolha do destino). Fica fora de sw.js
 * para ser testada sem o ambiente de worker.
 */

export const NOTIFICATION_ICON = "/icon-192.png";
export const NOTIFICATION_BADGE = "/badge-96.png";

/** `{title, body, url, tag, badge}` → o que o `showNotification` precisa. Tolera payload ausente, inválido ou parcial. */
export function buildNotification(raw) {
  let data = null;
  try {
    data = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    data = null;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) data = {};
  const text = (v) => (typeof v === "string" && v.trim() ? v : undefined);
  const badge = Number.isFinite(Number(data.badge)) && data.badge !== null && data.badge !== "" ? Math.max(0, Math.floor(Number(data.badge))) : null;
  const options = {
    body: text(data.body),
    tag: text(data.tag),
    renotify: Boolean(text(data.tag)),
    icon: NOTIFICATION_ICON,
    badge: NOTIFICATION_BADGE,
    data: { url: text(data.url) ?? "/" },
  };
  return { title: text(data.title) ?? "Fincla", options, badge };
}

/** Destino do toque: só mesma origem; qualquer outra coisa (externa, inválida) vira "/". */
export function resolveNotificationUrl(url, origin) {
  try {
    const target = new URL(typeof url === "string" && url ? url : "/", origin);
    if (target.origin !== origin) return "/";
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return "/";
  }
}
