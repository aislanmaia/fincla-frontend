import { useCallback, useEffect, useRef, useState } from "react";

import { handleApiError } from "../../../api/client";
import { listConnectorGrants, listRevokedConnectorGrants, revokeConnectorGrant, setConnectorGrantPaused, setConnectorGrantWriteEnabled } from "../../../api/connector";

/**
 * Conexões do conector. `enabled` falso (mock/sem organização) não chama a API: lista vazia, pronta.
 * `status`: "loading" | "ready" | "error". Pausar/revogar atualizam a lista local pela resposta da API.
 */
export function useConnectorGrants(enabled = true) {
  const [grants, setGrants] = useState([]);
  const [revoked, setRevoked] = useState([]);
  const [personalKeysAllowed, setPersonalKeysAllowed] = useState(false);
  const [status, setStatus] = useState(enabled ? "loading" : "ready");
  const [error, setError] = useState("");
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!enabled) { setStatus("ready"); return; }
    if (!silent) setStatus("loading");
    try {
      // As revogadas são um extra: se a chamada falhar, a lista ativa continua valendo (a área só some).
      const [res, gone] = await Promise.all([
        listConnectorGrants(),
        Promise.resolve().then(() => listRevokedConnectorGrants()).catch(() => null),
      ]);
      if (!alive.current) return;
      setRevoked(gone?.items ?? []);
      setGrants(res.items ?? []);
      setPersonalKeysAllowed(Boolean(res.personal_keys_allowed));
      setError("");
      setStatus("ready");
    } catch (e) {
      if (!alive.current) return;
      if (silent) return;
      setError(handleApiError(e));
      setStatus("error");
    }
  }, [enabled]);

  useEffect(() => { void load(); }, [load]);

  const setPaused = useCallback(async (id, paused) => {
    const item = await setConnectorGrantPaused(id, paused);
    if (alive.current) setGrants((prev) => prev.map((g) => (g.id === id ? item : g)));
    return item;
  }, []);

  const setWriteEnabled = useCallback(async (id, enabled) => {
    const item = await setConnectorGrantWriteEnabled(id, enabled);
    if (alive.current) setGrants((prev) => prev.map((g) => (g.id === id ? item : g)));
    return item;
  }, []);

  const revoke = useCallback(async (id) => {
    await revokeConnectorGrant(id);
    if (alive.current) setGrants((prev) => prev.filter((g) => g.id !== id));
    // Recarrega as duas listas: a conexão recém-revogada entra em "Conexões removidas" se já escreveu algo.
    await load({ silent: true });
  }, [load]);

  return { grants, revoked, personalKeysAllowed, status, error, reload: load, setPaused, setWriteEnabled, revoke };
}
