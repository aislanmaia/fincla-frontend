import { useCallback, useRef, useState } from "react";
import { toRequestError, useKeyedResource } from "../../../cards/model/hooks/requestKey.js";
import { listDebtEvents } from "../../../../../api/debts";
import { debtRequestKey } from "../debtFormat.js";
import { useRefetchOnDebtChange } from "./debtInvalidation.js";

const NO_MORE = { key: null, base: null, pages: [], loading: false, error: null };

/**
 * E7: o histórico da dívida, mais recente primeiro. A 1ª página vem pelo motor de leitura (memória por organização, R-G15);
 * "carregar mais" pede `before_sequence` = o cursor da última página. Páginas extras valem só para a chave e a 1ª página em
 * que foram pedidas: trocar de organização/dívida ou recarregar a 1ª página as descarta, e uma resposta de "carregar mais"
 * que volta depois disso nunca entra na lista.
 */
export function useDebtEvents({ organizationId, debtId, limit = 50, enabled = true } = {}) {
  const key = debtId ? debtRequestKey("events", organizationId, debtId, limit) : null;
  const resource = useKeyedResource({ key, load: () => listDebtEvents(organizationId, debtId, { limit }), enabled });
  useRefetchOnDebtChange({ organizationId, debtId, reload: resource.reload, enabled: enabled && Boolean(debtId) });
  const [more, setMore] = useState(NO_MORE);
  const current = useRef({ key, base: resource.data });
  current.current = { key, base: resource.data };

  const valid = more.key === key && more.base === resource.data && resource.data != null;
  const pages = valid ? more.pages : [];
  const lastPage = pages.length ? pages[pages.length - 1] : resource.data;
  const next = lastPage?.next_before_sequence ?? null;
  const loadingMore = valid && more.loading;

  const loadMore = useCallback(async () => {
    const { key: k, base } = current.current;
    if (!k || base == null || next == null || loadingMore) return;
    const keep = valid ? pages : [];
    setMore({ key: k, base, pages: keep, loading: true, error: null });
    const stillMine = () => current.current.key === k && current.current.base === base;
    try {
      const page = await listDebtEvents(organizationId, debtId, { limit, beforeSequence: next });
      if (!stillMine()) return;
      setMore({ key: k, base, pages: [...keep, page], loading: false, error: null });
    } catch (error) {
      if (!stillMine()) return;
      setMore({ key: k, base, pages: keep, loading: false, error: toRequestError(error) });
    }
  }, [organizationId, debtId, limit, next, loadingMore, valid, pages]);

  const items = resource.data ? [...resource.data.items, ...pages.flatMap((p) => p.items)] : [];
  return {
    ...resource,
    items,
    hasMore: resource.data != null && next != null,
    loadingMore,
    loadMoreError: valid ? more.error : null,
    loadMore,
  };
}
