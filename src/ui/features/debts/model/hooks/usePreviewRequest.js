import { useCallback, useEffect, useRef, useState } from "react";
import { isCancel } from "axios";
import { toRequestError } from "../../../cards/model/hooks/requestKey.js";
import { debtRequestKey } from "../debtFormat.js";

const IDLE = { status: "idle", data: null, error: null, slow: false, previous: null };

/**
 * Motor das prévias de Dívidas (nada grava): Simular (E26), opções do banco (E29), confirmação do Quitar (E27).
 *
 * - A chave é organização + dívida + o corpo (JSON): o mesmo corpo em objeto novo não refaz o pedido (R-G15).
 * - `delay` > 0: o pedido sai `delay` ms depois da última mudança do corpo (debounce); `delay` 0: sai na hora.
 * - Corpo/organização/dívida novos cancelam o pedido no ar (`AbortController`) e a resposta dele nunca chega à tela.
 * - `slowAfter` (ms): com o pedido no ar há mais que isso, `slow: true` ("Contas longas levam alguns segundos.").
 * - Erro é `status: "error"` com `{ status, code, … }` (`toRequestError` + `detail.error`); `retry()` refaz na hora.
 * - `previous`: o último resultado pronto da MESMA organização + dívida, para a tela manter os números enquanto recalcula.
 */
export function usePreviewRequest({ kind, organizationId, debtId, body, request, delay = 0, slowAfter = null, enabled = true }) {
  const scope = enabled && debtId && body ? debtRequestKey(kind, organizationId, debtId) : null;
  const key = scope ? `${scope}|${JSON.stringify(body)}` : null;
  const [state, setState] = useState(() => ({ key: null, scope: null, ...IDLE }));
  const [attempt, setAttempt] = useState({ n: 0, immediate: false });
  const requestRef = useRef(request);
  requestRef.current = request;
  const bodyRef = useRef(body);
  bodyRef.current = body;
  const lastReady = useRef({ scope: null, data: null });

  useEffect(() => {
    if (!key) return undefined;
    const previous = lastReady.current.scope === scope ? lastReady.current.data : null;
    setState({ key, scope, status: "loading", data: null, error: null, slow: false, previous });
    const controller = new AbortController();
    let alive = true;
    let slowTimer = null;
    const fire = () => {
      if (slowAfter != null) slowTimer = setTimeout(() => { if (alive) setState((s) => (s.key === key ? { ...s, slow: true } : s)); }, slowAfter);
      Promise.resolve()
        .then(() => requestRef.current(bodyRef.current, controller.signal))
        .then(
          (data) => {
            if (!alive) return;
            lastReady.current = { scope, data };
            setState({ key, scope, status: "ready", data, error: null, slow: false, previous });
          },
          (error) => {
            if (!alive || isCancel(error) || controller.signal.aborted) return;
            const failure = { ...toRequestError(error), code: error?.response?.data?.detail?.error ?? null };
            setState({ key, scope, status: "error", data: null, error: failure, slow: false, previous });
          },
        )
        .finally(() => { if (slowTimer) clearTimeout(slowTimer); });
    };
    const wait = attempt.immediate ? 0 : delay;
    const timer = wait > 0 ? setTimeout(fire, wait) : null;
    if (!timer) fire();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      if (slowTimer) clearTimeout(slowTimer);
      controller.abort();
    };
    // `scope` está contido em `key`; `delay`/`slowAfter` são fixos por hook.
  }, [key, attempt]);

  const retry = useCallback(() => setAttempt((a) => ({ n: a.n + 1, immediate: true })), []);

  if (!key) return { ...IDLE, retry };
  if (state.key !== key) {
    // Renderização entre a troca de chave e o efeito: nunca mostra a resposta da chave anterior.
    const previous = lastReady.current.scope === scope ? lastReady.current.data : null;
    return { status: "loading", data: null, error: null, slow: false, previous, retry };
  }
  return { status: state.status, data: state.data, error: state.error, slow: state.slow, previous: state.previous, retry };
}
