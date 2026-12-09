import { NAVIGATE_MESSAGE, resolveNotificationUrl } from "./pushPayload.js";

/**
 * O app ouve o service worker: ao tocar numa notificação com o app aberto, o SW manda `{type: "fincla:navigate", url}`
 * e o roteador navega sem recarregar. A url é revalidada aqui (mesma origem), por defesa.
 */
export function listenForNotificationNavigation(container, navigate, origin = window.location.origin) {
  const onMessage = (event) => {
    if (event.data?.type !== NAVIGATE_MESSAGE) return;
    try {
      navigate(resolveNotificationUrl(event.data.url, origin));
    } catch {
      /* sem navegação, o app segue onde estava */
    }
  };
  container.addEventListener("message", onMessage);
  return () => container.removeEventListener("message", onMessage);
}
