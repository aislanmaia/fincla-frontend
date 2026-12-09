/// <reference lib="webworker" />
import { clientsClaim } from "workbox-core";
import { isCacheableAssetResponse } from "./assetResponse.js";
import { buildNotification, resolveNotificationUrl } from "./pushPayload.js";
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from "workbox-precaching";
import { ExpirationPlugin } from "workbox-expiration";
import { registerRoute } from "workbox-routing";
import { CacheFirst, NetworkOnly } from "workbox-strategies";

/*
 * Service worker do Fincla. Regras:
 * - Precache: só offline.html e ícones. O index.html NUNCA.
 * - Assets com hash (/assets/*.js|css|woff|woff2, mesma origem): CacheFirst em runtime, cache próprio com expiração.
 *   Nome com hash no arquivo = conteúdo imutável, então é seguro.
 * - Navegação: sempre a rede. Se falhar, a página offline.html. Nada de index.html em cache,
 *   para ninguém ficar preso numa versão velha enquanto está online.
 * - Nada de API: nenhuma outra rota é interceptada (api.fincla.com e /v1/ passam direto).
 * - Versão nova NÃO assume sozinha (sem skipWaiting no install): espera a mensagem SKIP_WAITING
 *   enviada pelo botão "Atualizar".
 */
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

registerRoute(
  ({ url, request }) => request.mode !== "navigate" && url.origin === self.location.origin && /^\/assets\/.+\.(?:js|css|woff2?)$/.test(url.pathname),
  new CacheFirst({
    cacheName: "fincla-assets-v1",
    plugins: [
      { cacheWillUpdate: async ({ request, response }) => (isCacheableAssetResponse(response, new URL(request.url).pathname) ? response : null) },
      new ExpirationPlugin({ maxEntries: 80, maxAgeSeconds: 30 * 24 * 60 * 60, purgeOnQuotaError: true }),
    ],
  }),
);

const networkOnly = new NetworkOnly();
registerRoute(
  ({ request }) => request.mode === "navigate",
  async (options) => {
    try {
      return await networkOnly.handle(options);
    } catch {
      return (await matchPrecache("/offline.html")) ?? Response.error();
    }
  },
);

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

/* Push de fatura: mostra a notificação e acerta o selo do ícone. */
self.addEventListener("push", (event) => {
  let raw = null;
  try {
    raw = event.data ? event.data.text() : null;
  } catch {
    raw = null;
  }
  const { title, options, badge } = buildNotification(raw);
  const setBadge = async () => {
    if (badge === null) return;
    try {
      if (badge > 0 && self.navigator?.setAppBadge) await self.navigator.setAppBadge(badge);
      else if (self.navigator?.clearAppBadge) await self.navigator.clearAppBadge();
    } catch {
      /* selo é cortesia */
    }
  };
  event.waitUntil(Promise.all([self.registration.showNotification(title, options), setBadge()]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = resolveNotificationUrl(event.notification.data?.url, self.location.origin);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) {
        try {
          const navigated = await open.navigate(url);
          await (navigated ?? open).focus();
          return;
        } catch {
          /* cai para openWindow */
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});

// Só assume as abas depois que a pessoa aceitou a atualização (skipWaiting acima).
clientsClaim();
