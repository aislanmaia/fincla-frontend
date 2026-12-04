import { useCallback, useSyncExternalStore } from "react";
import { useRouter } from "@tanstack/react-router";

import { FC } from "./searchContract.js";

// Sem roteador (testes isolados de tela) a janela mora num valor compartilhado do módulo, para que as peças da mesma tela enxerguem a mesma janela;
// zera quando a última peça desmonta.
const fallback = { value: null, card: null, listeners: new Set() };
const fallbackSet = (next, card = null) => { fallback.value = next; fallback.card = card; fallback.listeners.forEach((l) => l()); };
const fallbackSubscribe = (cb) => {
  fallback.listeners.add(cb);
  return () => { fallback.listeners.delete(cb); if (fallback.listeners.size === 0) { fallback.value = null; fallback.card = null; } };
};

/**
 * Janela aberta (folha, diálogo, vitrine) no endereço: `?panel=<nome>`. O voltar do aparelho fecha a janela e, depois de uma ida a outra tela, a reabre.
 *
 * - `open(value, { replace })`: PUSH (um passo do histórico, marcado com `state.panelPushed`). Com outra janela já aberta troca por REPLACE,
 *   salvo `replace: false` (janela aberta a partir de outra que deve voltar a ela: Editar limite dentro da folha do limite).
 * - `close()`: se o passo foi criado por nosso `open`, `history.back()` (um voltar só); se a página já chegou com a janela (link colado, recarga), REPLACE sem o parâmetro.
 * - `open(value, { card })`: guarda o `public_id` do cartão da janela em `?panel_card=` (o cartão que não é o da frente); `card` devolve esse valor.
 * - `clear()`: sempre REPLACE sem o parâmetro (valor sem dado: cartão que sumiu, tema sem conteúdo).
 * Sem roteador (testes isolados de tela) usa um valor compartilhado do módulo, com a mesma interface.
 */
export function useUrlPanel() {
  const router = useRouter({ warn: false });
  const location = useSyncExternalStore(
    router ? (cb) => router.subscribe("onResolved", cb) : fallbackSubscribe,
    () => (router ? router.state.location : null),
    () => null,
  );
  const local = useSyncExternalStore(fallbackSubscribe, () => fallback.value, () => null);
  const localCard = useSyncExternalStore(fallbackSubscribe, () => fallback.card, () => null);
  const raw = router ? location?.search?.[FC.PANEL] : local;
  const cardRaw = router ? location?.search?.[FC.PANEL_CARD] : localCard;
  const value = typeof raw === "string" && raw !== "" ? raw : null;

  const open = useCallback((next, opts = {}) => {
    if (!router) { fallbackSet(next, opts.card ?? null); return; }
    const current = router.state.location;
    const has = current.search?.[FC.PANEL] != null;
    const replace = opts.replace ?? has;
    const pushed = replace ? Boolean(current.state?.panelPushed) : true;
    router.navigate({ search: (prev) => ({ ...prev, [FC.PANEL]: next, [FC.PANEL_CARD]: opts.card ?? undefined }), replace, state: pushed ? { panelPushed: true } : undefined });
  }, [router]);

  const clear = useCallback(() => {
    if (!router) { fallbackSet(null); return; }
    if (router.state.location.search?.[FC.PANEL] == null) return;
    router.navigate({ search: (prev) => ({ ...prev, [FC.PANEL]: undefined, [FC.PANEL_CARD]: undefined }), replace: true, state: undefined });
  }, [router]);

  const close = useCallback(() => {
    if (!router) { fallbackSet(null); return; }
    const current = router.state.location;
    if (current.search?.[FC.PANEL] == null) return;
    if (current.state?.panelPushed) router.history.back();
    else clear();
  }, [router, clear]);

  return { value, card: typeof cardRaw === "string" ? cardRaw : null, open, close, clear };
}
