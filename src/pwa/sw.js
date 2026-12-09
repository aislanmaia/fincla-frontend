/// <reference lib="webworker" />
import { clientsClaim } from "workbox-core";
import { isCacheableAssetResponse } from "./assetResponse.js";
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
// Só assume as abas depois que a pessoa aceitou a atualização (skipWaiting acima).
clientsClaim();
