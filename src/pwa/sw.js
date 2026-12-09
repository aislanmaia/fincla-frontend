/// <reference lib="webworker" />
import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from "workbox-precaching";
import { registerRoute } from "workbox-routing";
import { NetworkOnly } from "workbox-strategies";

/*
 * Service worker do Fincla. Regras:
 * - Só assets com hash do build (+ ícones e offline.html) entram no precache. O index.html NUNCA.
 * - Navegação: sempre a rede. Se falhar, a página offline.html. Nada de index.html em cache,
 *   para ninguém ficar preso numa versão velha enquanto está online.
 * - Nada de API: nenhuma outra rota é interceptada (api.fincla.com e /v1/ passam direto).
 * - Versão nova NÃO assume sozinha (sem skipWaiting no install): espera a mensagem SKIP_WAITING
 *   enviada pelo botão "Atualizar".
 */
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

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
