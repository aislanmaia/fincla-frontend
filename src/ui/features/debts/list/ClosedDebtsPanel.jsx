import React, { useRef, useState } from "react";

import { BottomSheet } from "../../../components/BottomSheet.jsx";
import { SideDrawer } from "../../../components/SideDrawer.jsx";
import { Btn } from "../../../components/primitives.jsx";
import { SkelBlock } from "../../../components/Skeleton.jsx";
import { PILL_PAD, RADIUS, SIZE, SPACE, T, TOUCH_TARGET } from "../../../tokens.js";
import { TYPE } from "../../../typography.js";
import { fmtDate } from "../model/debtFormat.js";
import { closedRowMeta } from "./listModel.js";

const byDesc = (key) => (a, b) => String(b[key] ?? "").localeCompare(String(a[key] ?? ""));

function Row({ item, isMobile, busy, onOpen, onUnarchive, readOnly = false }) {
  const archived = item.status === "archived";
  if (isMobile) {
    const meta = archived ? `${item.counterparty_name ? `${item.counterparty_name} · ` : ""}arquivada em ${fmtDate(item.archived_at)}` : `quitada em ${fmtDate(item.settled_on)}${item.counterparty_name ? ` · ${item.counterparty_name}` : ""}`;
    return (
      <div data-testid="closed-row" style={{ display: "flex", alignItems: "center", gap: SPACE[8], minHeight: TOUCH_TARGET, padding: `${SPACE[10]}px 0`, borderTop: `1px solid ${T.grayLight}` }}>
        <button type="button" onClick={() => onOpen(item.id)} style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", textAlign: "left", border: 0, background: "transparent", cursor: "pointer", padding: 0 }}>
          <span style={{ display: "flex", alignItems: "center", gap: SPACE[6] }}>
            <span style={{ ...TYPE.rowName, color: T.ink }}>{item.name}</span>
            {archived ? null : <span style={{ ...TYPE.stateTag, color: T.inkMid, background: T.grayLight, borderRadius: RADIUS.pill, padding: PILL_PAD }}>quitada</span>}
          </span>
          <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{meta}</span>
        </button>
        {archived && !readOnly ? <Btn variant="secondary" size="sm" disabled={busy} onClick={() => onUnarchive(item)}>Desarquivar</Btn> : null}
        <span aria-hidden="true" style={{ ...TYPE.lead, color: T.inkFaint }}>›</span>
      </div>
    );
  }
  return (
    <div data-testid="closed-row" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", alignItems: "center", gap: SPACE[12], padding: `${SPACE[14]}px 0`, borderTop: `1px solid ${T.grayLight}` }}>
      <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: SPACE[2] }}>
        <span style={{ ...TYPE.rowName, color: T.ink }}>{item.name}</span>
        <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{closedRowMeta(item)}</span>
      </div>
      <div style={{ display: "flex", gap: SPACE[8] }}>
        <Btn variant="secondary" size="sm" onClick={() => onOpen(item.id)}>Detalhe</Btn>
        {archived && !readOnly ? <Btn variant="secondary" size="sm" disabled={busy} onClick={() => onUnarchive(item)}>Desarquivar</Btn> : null}
      </div>
    </div>
  );
}

/**
 * Gaveta (computador) / folha (celular) “Dívidas quitadas e arquivadas · n” (L47, L-M13, P1), no molde de `ArchivedCardsPanel`.
 * `resource` = E1 `status=closed`. “Desarquivar” → `onUnarchive(item)` → `{ ok, message }` (o aviso com Desfazer é de quem chama).
 */
export function ClosedDebtsPanel({ resource, count, isMobile, onOpen, onUnarchive, onRetry, onClose, readOnly = false }) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const unarchive = async (item) => {
    if (running.current) return;
    running.current = true; setBusy(true); setError(null);
    let result;
    try { result = await onUnarchive(item); } catch { result = { ok: false }; }
    running.current = false; setBusy(false);
    if (!result?.ok) setError(result?.message ?? "Não foi possível desarquivar a dívida.");
  };
  const items = resource.status === "ready" ? (resource.data?.items ?? []) : [];
  const settled = items.filter((i) => i.status === "settled").sort(byDesc("settled_on"));
  const archived = items.filter((i) => i.status === "archived").sort(byDesc("archived_at"));
  const title = `Dívidas quitadas e arquivadas · ${count}`;
  const subtitle = isMobile ? "Fora dos totais; o histórico continua." : "Fora da lista e dos totais; o histórico continua";
  const group = (label, list) => (list.length ? (
    <div key={label} style={{ display: "flex", flexDirection: "column" }}>
      <span style={{ ...TYPE.groupLabel, color: T.inkLight, padding: `${SPACE[8]}px 0` }}>{`${label} · ${list.length}`}</span>
      {list.map((item) => <Row key={item.id} item={item} isMobile={isMobile} busy={busy} onOpen={onOpen} onUnarchive={unarchive} readOnly={readOnly} />)}
    </div>
  ) : null);
  const body = resource.status === "loading" || resource.status === "idle" ? (
    <div role="status" aria-busy="true" aria-label="Carregando dívidas quitadas e arquivadas" style={{ display: "flex", flexDirection: "column", gap: SPACE[12] }}>
      {[0, 1].map((i) => <SkelBlock key={i} height={SIZE.swatchLg * 3} />)}
    </div>
  ) : resource.status === "error" ? (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: SPACE[12] }}>
      <div role="alert" style={{ ...TYPE.note, color: T.redDeep }}>Não foi possível carregar as dívidas quitadas e arquivadas.</div>
      <Btn variant="secondary" size="sm" onClick={onRetry}>Tentar de novo</Btn>
    </div>
  ) : (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {error ? <div role="alert" style={{ ...TYPE.note, color: T.redDeep, paddingBottom: SPACE[8] }}>{error}</div> : null}
      {group("Quitadas", settled)}
      {group("Arquivadas", archived)}
    </div>
  );
  if (isMobile) {
    return (
      <BottomSheet native trapFocus writes="change" title={title} ariaLabel={title} subtitle={subtitle} onClose={onClose}>
        <div data-spec="L-M13" style={{ padding: `${SPACE[8]}px ${SPACE[16]}px ${SPACE[24]}px` }}>{body}</div>
      </BottomSheet>
    );
  }
  return (
    <SideDrawer title={title} ariaLabel={title} subtitle={subtitle} appearance="panel" width={SIZE.drawerW} closeSize={TOUCH_TARGET} writes="change" onClose={onClose}>
      <div data-spec="L47">{body}</div>
    </SideDrawer>
  );
}
