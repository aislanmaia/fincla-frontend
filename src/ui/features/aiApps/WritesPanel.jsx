import { useCallback, useEffect, useRef, useState } from "react";

import { handleApiError } from "../../../api/client";
import { listConnectorWrites, undoAllConnectorWrites, undoConnectorWrite } from "../../../api/connector";
import { CONTROL_H, RADIUS, SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { formatLastUse } from "./catalog.js";

const PAGE = 50;
export const CONFLICT_MESSAGE = "Esse registro foi alterado depois; desfaça no app.";
const NOT_UNDOABLE_MESSAGE = "Não há como desfazer esta escrita com segurança.";

const btn = (isMobile, danger) => ({
  ...TYPE.buttonSm, height: isMobile ? CONTROL_H.lg : CONTROL_H.sm, padding: `0 ${SPACE[12]}px`, borderRadius: RADIUS.option,
  border: `1.5px solid ${danger ? T.redBorder : T.border}`, background: T.surface, color: danger ? T.red : T.inkMid, cursor: "pointer", whiteSpace: "nowrap",
});
const statusOf = (err) => err?.response?.status;

/** Diálogo do "Desfazer tudo": confirma, roda os lotes com progresso e termina com o resumo. */
function UndoAllDialog({ grantId, appName, isMobile, onClose, onFinished }) {
  const [phase, setPhase] = useState("confirm"); // confirm | running | done | error
  const [totals, setTotals] = useState({ undone: 0, conflicts: 0, not_undoable: 0, failed: 0 });
  const [total, setTotal] = useState(null);
  const [error, setError] = useState("");
  const alive = useRef(true);
  // Repõe `true` na montagem: o StrictMode (dev) monta, limpa e monta de novo, e a limpeza deixaria `false`.
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const processed = totals.undone + totals.conflicts + totals.not_undoable + totals.failed;

  const run = async () => {
    setPhase("running");
    setError("");
    const acc = { undone: 0, conflicts: 0, not_undoable: 0, failed: 0 };
    let body;
    try {
      for (;;) {
        const res = await undoAllConnectorWrites(grantId, body);
        for (const k of Object.keys(acc)) acc[k] += res[k] ?? 0;
        if (!alive.current) return;
        setTotals({ ...acc });
        setTotal(acc.undone + acc.conflicts + acc.not_undoable + acc.failed + (res.remaining ?? 0));
        if (!res.has_more || res.next_before_call_id == null) break;
        body = { before_call_id: res.next_before_call_id };
      }
      if (alive.current) setPhase("done");
    } catch (e) {
      if (alive.current) { setError(handleApiError(e)); setPhase("error"); }
    } finally {
      onFinished();
    }
  };

  const running = phase === "running";
  return (
    <div role="dialog" aria-modal="true" aria-label="Desfazer tudo desta conexão" onClick={(e) => { if (e.target === e.currentTarget && !running) onClose(); }}
      style={{ position: "fixed", inset: 0, background: T.scrim, display: "flex", alignItems: isMobile ? "flex-end" : "center", justifyContent: "center", zIndex: 1000, padding: isMobile ? 0 : SPACE[16] }}>
      <div style={{ background: T.surface, borderRadius: isMobile ? RADIUS.sheet : RADIUS.modal, boxShadow: T.drawer, padding: SPACE[24], width: "100%", maxWidth: 440, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: SPACE[12] }}>
        <h2 style={{ ...TYPE.drawerTitle, color: T.ink, margin: 0 }}>Desfazer tudo de {appName}?</h2>
        {phase === "confirm" && <p style={{ ...TYPE.rowText, color: T.inkMid, margin: 0 }}>Isso reverte todas as alterações que este app fez no Fincla: lançamentos vão para a lixeira e orçamentos e metas voltam ao que eram. O que você mudou depois não é tocado: esses registros ficam como estão.</p>}
        {running && <p role="status" style={{ ...TYPE.rowText, color: T.inkMid, margin: 0 }}>{total == null ? "Desfazendo…" : `Desfazendo… ${processed} de ${total}`}</p>}
        {(phase === "done" || phase === "error") && (
          <div style={{ display: "flex", flexDirection: "column", gap: SPACE[4] }}>
            {phase === "error" && <p role="alert" style={{ ...TYPE.support, color: T.red, margin: 0 }}>Parou no meio: {error}</p>}
            <p role="status" style={{ ...TYPE.rowText, color: T.ink, margin: 0 }}>
              {totals.undone} desfeita{totals.undone === 1 ? "" : "s"}
              {totals.conflicts > 0 && ` · ${totals.conflicts} com registro alterado depois`}
              {totals.not_undoable > 0 && ` · ${totals.not_undoable} sem como desfazer`}
              {totals.failed > 0 && ` · ${totals.failed} com falha`}
            </p>
          </div>
        )}
        <div style={{ display: "flex", gap: SPACE[8], justifyContent: "flex-end", flexWrap: "wrap" }}>
          {phase === "confirm" && <button type="button" onClick={onClose} style={btn(isMobile, false)}>Cancelar</button>}
          {phase === "confirm" && <button type="button" onClick={run} style={{ ...btn(isMobile, false), border: "none", background: T.red, color: T.surface }}>Desfazer tudo</button>}
          {phase === "error" && <button type="button" onClick={run} style={btn(isMobile, false)}>Tentar de novo</button>}
          {(phase === "done" || phase === "error") && <button type="button" onClick={onClose} style={btn(isMobile, false)}>Fechar</button>}
        </div>
      </div>
    </div>
  );
}

function WriteRow({ w, state, isMobile, onUndo }) {
  const undone = Boolean(w.undone_at);
  const reason = state?.message || (!w.undoable && !undone ? NOT_UNDOABLE_MESSAGE : "");
  return (
    <li data-testid={`write-${w.call_id}`} style={{ display: "flex", gap: SPACE[12], alignItems: "flex-start", padding: `${SPACE[10]}px 0`, borderTop: `1px solid ${T.border}` }}>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: SPACE[2] }}>
        <span style={{ ...TYPE.rowText, color: undone ? T.inkGhost : T.ink, textDecoration: undone ? "line-through" : "none", wordBreak: "break-word" }}>{w.summary}</span>
        <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{formatLastUse(w.created_at)}{undone ? ` · desfeita ${formatLastUse(w.undone_at).toLowerCase()}` : ""}</span>
        {reason && <span role="status" style={{ ...TYPE.rowMeta, color: state?.message ? T.red : T.inkLight }}>{reason}</span>}
      </div>
      {!undone && (
        <button type="button" disabled={!w.undoable || state?.busy} onClick={() => onUndo(w)} aria-label={`Desfazer: ${w.summary}`}
          style={{ ...btn(isMobile, false), opacity: !w.undoable ? 0.5 : 1, cursor: !w.undoable ? "default" : "pointer" }}>{state?.busy ? "Desfazendo…" : "Desfazer"}</button>
      )}
    </li>
  );
}

/**
 * "Escritas recentes" de UMA conexão (ativa ou já revogada): lista paginada por cursor, "Desfazer" por item e
 * "Desfazer tudo desta conexão". Quem monta decide onde (linha expandida, folha de detalhe, área de removidas).
 */
export function WritesPanel({ grantId, appName, isMobile = false, onNotify, onChanged }) {
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);
  const [rows, setRows] = useState({});
  const [undoAll, setUndoAll] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const res = await listConnectorWrites(grantId, { limit: PAGE });
      if (!alive.current) return;
      setItems(res.items ?? []);
      setCursor(res.next_cursor ?? null);
      setRows({});
      setStatus("ready");
    } catch (e) {
      if (!alive.current) return;
      setError(handleApiError(e));
      setStatus("error");
    }
  }, [grantId]);
  useEffect(() => { void load(); }, [load]);

  const loadMore = async () => {
    setMore(true);
    try {
      const res = await listConnectorWrites(grantId, { limit: PAGE, cursor });
      if (!alive.current) return;
      setItems((prev) => [...prev, ...(res.items ?? [])]);
      setCursor(res.next_cursor ?? null);
    } catch (e) {
      if (alive.current) setError(handleApiError(e));
    } finally {
      if (alive.current) setMore(false);
    }
  };

  const patchRow = (id, v) => setRows((prev) => ({ ...prev, [id]: v }));
  const undo = async (w) => {
    patchRow(w.call_id, { busy: true });
    try {
      await undoConnectorWrite(w.call_id);
      if (!alive.current) return;
      setItems((prev) => prev.map((x) => (x.call_id === w.call_id ? { ...x, undone_at: new Date().toISOString().slice(0, 19), undoable: false } : x)));
      patchRow(w.call_id, null);
      onNotify?.("Alteração desfeita.");
      onChanged?.();
    } catch (e) {
      if (!alive.current) return;
      const code = statusOf(e);
      if (code === 409) patchRow(w.call_id, { message: CONFLICT_MESSAGE });
      else if (code === 422) {
        setItems((prev) => prev.map((x) => (x.call_id === w.call_id ? { ...x, undoable: false } : x)));
        patchRow(w.call_id, { message: NOT_UNDOABLE_MESSAGE });
      } else patchRow(w.call_id, { message: handleApiError(e) });
    }
  };

  const hasUndoable = items.some((w) => w.undoable);
  return (
    <div data-testid="writes-panel" style={{ display: "flex", flexDirection: "column", gap: SPACE[8], minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[12], flexWrap: "wrap" }}>
        <h4 style={{ ...TYPE.rowName, color: T.ink, margin: 0 }}>Escritas recentes</h4>
        {status === "ready" && hasUndoable && <button type="button" onClick={() => setUndoAll(true)} style={btn(isMobile, true)}>Desfazer tudo desta conexão</button>}
      </div>
      {status === "loading" && <p role="status" style={{ ...TYPE.support, color: T.inkLight, margin: 0 }}>Carregando…</p>}
      {status === "error" && (
        <div role="alert" style={{ ...TYPE.support, color: T.red, display: "flex", gap: SPACE[8], alignItems: "center", flexWrap: "wrap" }}>
          <span>{error}</span><button type="button" onClick={load} style={btn(isMobile, false)}>Tentar de novo</button>
        </div>
      )}
      {status === "ready" && items.length === 0 && <p style={{ ...TYPE.support, color: T.inkLight, margin: 0 }}>Este app ainda não alterou nada.</p>}
      {status === "ready" && items.length > 0 && (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {items.map((w) => <WriteRow key={w.call_id} w={w} state={rows[w.call_id]} isMobile={isMobile} onUndo={undo} />)}
        </ul>
      )}
      {status === "ready" && cursor && <button type="button" disabled={more} onClick={loadMore} style={{ ...btn(isMobile, false), alignSelf: "flex-start" }}>{more ? "Carregando…" : "Carregar mais"}</button>}
      {undoAll && <UndoAllDialog grantId={grantId} appName={appName} isMobile={isMobile} onClose={() => setUndoAll(false)} onFinished={() => { onChanged?.(); if (alive.current) void load(); }} />}
    </div>
  );
}
