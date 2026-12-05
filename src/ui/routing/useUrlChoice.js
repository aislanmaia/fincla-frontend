import { useCallback, useSyncExternalStore } from "react";
import { useRouter } from "@tanstack/react-router";

const store = { values: {}, listeners: new Set() };
const subscribe = (cb) => { store.listeners.add(cb); return () => { store.listeners.delete(cb); if (store.listeners.size === 0) store.values = {}; }; };

/**
 * Uma escolha da tela (filtro de aba) no endereço: `?<key>=<valor>`, trocada por REPLACE (não é um passo do histórico). `null` é a ausência do parâmetro.
 * Valor fora de `allowed` conta como ausente. Sem roteador (testes isolados) usa um valor compartilhado do módulo.
 */
export function useUrlChoice(key, allowed) {
  const router = useRouter({ warn: false });
  const location = useSyncExternalStore(
    router ? (cb) => router.subscribe("onResolved", cb) : subscribe,
    () => (router ? router.state.location : null),
    () => null,
  );
  const local = useSyncExternalStore(subscribe, () => store.values[key] ?? null, () => null);
  const raw = router ? location?.search?.[key] : local;
  const value = typeof raw === "string" && allowed.includes(raw) ? raw : null;
  const set = useCallback((next) => {
    if (!router) { store.values = { ...store.values, [key]: next ?? null }; store.listeners.forEach((l) => l()); return; }
    router.navigate({ search: (prev) => ({ ...prev, [key]: next ?? undefined }), replace: true, state: router.state.location.state?.panelPushed ? { panelPushed: true } : undefined });
  }, [router, key]);
  return [value, set];
}
