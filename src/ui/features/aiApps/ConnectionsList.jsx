import { useState } from "react";

import { BottomSheet } from "../../components/BottomSheet.jsx";
import { CONTROL_H, RADIUS, SPACE, T } from "../../tokens.js";
import { G, TYPE } from "../../typography.js";
import { orgSummary, permissionLabel, formatLastUse } from "./catalog.js";

const outlineBtn = (isMobile, danger) => ({
  ...TYPE.buttonSm, height: isMobile ? CONTROL_H.lg : CONTROL_H.sm, padding: `0 ${SPACE[12]}px`, borderRadius: RADIUS.option,
  border: `1.5px solid ${danger ? T.redBorder : T.border}`, background: T.surface, color: danger ? T.red : T.inkMid, cursor: "pointer", whiteSpace: "nowrap",
});

const statusText = (g) => (g.status === "paused" ? "pausado" : "ativo");
const statusColor = (g) => (g.status === "paused" ? T.amberInk : T.greenDeep);
const kindNote = (g) => (g.kind === "personal_key" && g.key_prefix ? `chave ${g.key_prefix}…` : null);

function GrantActions({ grant, busy, isMobile, onTogglePause, onRevoke }) {
  const paused = grant.status === "paused";
  return (
    <>
      <button type="button" disabled={busy} onClick={() => onTogglePause(grant)} style={outlineBtn(isMobile, false)}>{paused ? "Retomar" : "Pausar"}</button>
      <button type="button" disabled={busy} onClick={() => onRevoke(grant)} style={outlineBtn(isMobile, true)}>Revogar</button>
    </>
  );
}

function DesktopTable({ grants, busyId, onTogglePause, onRevoke }) {
  const th = { ...TYPE.chipLabel, color: T.inkLight, textAlign: "left", padding: `${SPACE[10]}px ${SPACE[12]}px` };
  const td = { ...TYPE.support, color: T.ink, padding: `${SPACE[14]}px ${SPACE[12]}px`, verticalAlign: "top" };
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr><th style={th}>App</th><th style={th}>Organizações</th><th style={th}>Pode</th><th style={th}>Último uso</th><th style={{ ...th, textAlign: "right" }}>Ações</th></tr>
        </thead>
        <tbody>
          {grants.map((g) => (
            <tr key={g.id} data-testid={`grant-${g.id}`} style={{ borderTop: `1px solid ${T.border}` }}>
              <td style={{ ...td, ...TYPE.rowName }}>{g.app_name} <span style={{ ...TYPE.rowMeta, color: statusColor(g) }}>· {statusText(g)}</span>
                {kindNote(g) && <div style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{kindNote(g)}</div>}
              </td>
              <td style={td}>{orgSummary(g.organizations)}</td>
              <td style={td}>{permissionLabel(g.scopes)}</td>
              <td style={{ ...td, color: T.inkLight }}>{formatLastUse(g.last_used_at)}</td>
              <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap" }}>
                <span style={{ display: "inline-flex", gap: SPACE[8] }}>
                  <GrantActions grant={g} busy={busyId === g.id} isMobile={false} onTogglePause={onTogglePause} onRevoke={onRevoke} />
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MobileRows({ grants, onOpen }) {
  return (
    <div>
      {grants.map((g, i) => (
        <button key={g.id} type="button" data-testid={`grant-${g.id}`} onClick={() => onOpen(g)}
          style={{ ...G, width: "100%", minHeight: 60, display: "flex", alignItems: "center", gap: SPACE[10], padding: `${SPACE[8]}px ${SPACE[16]}px`, border: "none", borderTop: i ? `1px solid ${T.border}` : "none", background: T.surface, textAlign: "left", cursor: "pointer", color: T.ink }}>
          <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: SPACE[2] }}>
            <span style={{ ...TYPE.rowName, fontSize: 15 }}>{g.app_name}{g.status === "paused" && <span style={{ ...TYPE.rowMeta, color: statusColor(g) }}> · pausado</span>}</span>{/* tokens-ok: 15 = rowTextSheet, nome em linha no celular */}
            <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{orgSummary(g.organizations)} · {permissionLabel(g.scopes)} · {formatLastUse(g.last_used_at)}</span>
          </span>
          <span aria-hidden="true" style={{ color: T.inkFaint }}>›</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Lista "CONEXÕES · N". No computador é tabela com Pausar/Retomar e Revogar na linha; no celular, linhas que
 * abrem uma folha com os detalhes e as mesmas ações (alvos de 44).
 */
export function ConnectionsList({ grants, busyId, isMobile, onTogglePause, onRevoke }) {
  const [detailId, setDetailId] = useState(null);
  const detail = grants.find((g) => g.id === detailId) ?? null;
  return (
    <section id="ai-apps-connections" aria-label="Conexões" style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}>
      {isMobile && <h3 style={{ ...TYPE.groupLabel, color: T.inkLight, margin: 0, letterSpacing: "0.08em" }}>Conexões · {grants.length}</h3>}{/* tokens-ok: letterSpacing do rótulo de grupo da prancha */}
      <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, overflow: "hidden" }}>
        {!isMobile && <h3 style={{ ...TYPE.cardTitle, color: T.ink, margin: 0, padding: `${SPACE[16]}px ${SPACE[20]}px`, borderBottom: `1px solid ${T.border}` }}>Conexões{" "}<span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>· {grants.length}</span></h3>}
        {grants.length === 0 ? (
          <p style={{ ...TYPE.rowText, color: T.inkLight, margin: 0, padding: `${SPACE[20]}px ${SPACE[16]}px` }}>Nenhum app conectado ainda. Escolha um app acima para ver como conectar.</p>
        ) : isMobile ? (
          <MobileRows grants={grants} onOpen={(g) => setDetailId(g.id)} />
        ) : (
          <DesktopTable grants={grants} busyId={busyId} onTogglePause={onTogglePause} onRevoke={onRevoke} />
        )}
      </div>
      {detail && (
        <BottomSheet title={detail.app_name} onClose={() => setDetailId(null)} testIdPrefix="grant-sheet" trapFocus>
          <div style={{ display: "flex", flexDirection: "column", gap: SPACE[12], padding: `0 ${SPACE[16]}px ${SPACE[24]}px` }}>
            <dl style={{ ...TYPE.rowText, margin: 0, color: T.ink, display: "grid", gridTemplateColumns: "auto 1fr", columnGap: SPACE[12], rowGap: SPACE[4] }}>
              <dt style={{ color: T.inkLight }}>Organizações</dt><dd style={{ margin: 0 }}>{orgSummary(detail.organizations)}</dd>
              <dt style={{ color: T.inkLight }}>Pode</dt><dd style={{ margin: 0 }}>{permissionLabel(detail.scopes)}</dd>
              <dt style={{ color: T.inkLight }}>Último uso</dt><dd style={{ margin: 0 }}>{formatLastUse(detail.last_used_at)}</dd>
              <dt style={{ color: T.inkLight }}>Situação</dt><dd style={{ margin: 0, color: statusColor(detail) }}>{statusText(detail)}</dd>
            </dl>
            <div style={{ display: "flex", gap: SPACE[8] }}>
              <GrantActions grant={detail} busy={busyId === detail.id} isMobile onTogglePause={onTogglePause} onRevoke={(g) => { setDetailId(null); onRevoke(g); }} />
            </div>
          </div>
        </BottomSheet>
      )}
    </section>
  );
}

/** Confirmação do Revogar: o acesso cai na hora e não há "desfazer", então a frase diz isso antes do clique. */
export function RevokeDialog({ grant, busy, error, isMobile, onCancel, onConfirm }) {
  return (
    <div role="dialog" aria-modal="true" aria-label="Confirmar revogação" onClick={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}
      style={{ position: "fixed", inset: 0, background: T.scrim, display: "flex", alignItems: isMobile ? "flex-end" : "center", justifyContent: "center", zIndex: 1000, padding: isMobile ? 0 : SPACE[16] }}>
      <div style={{ background: T.surface, borderRadius: isMobile ? RADIUS.sheet : RADIUS.modal, boxShadow: T.drawer, padding: SPACE[24], width: "100%", maxWidth: 440, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: SPACE[12] }}>
        <h2 style={{ ...TYPE.drawerTitle, color: T.ink, margin: 0 }}>Revogar o acesso de {grant.app_name}?</h2>
        <p style={{ ...TYPE.rowText, color: T.inkMid, margin: 0 }}>O app perde o acesso ao Fincla agora, na hora. Para voltar a usá-lo, será preciso conectar de novo.</p>
        {error && <p role="alert" style={{ ...TYPE.support, color: T.red, margin: 0 }}>{error}</p>}
        <div style={{ display: "flex", gap: SPACE[8], justifyContent: "flex-end", flexWrap: "wrap" }}>
          <button type="button" onClick={onCancel} disabled={busy} style={outlineBtn(isMobile, false)}>Cancelar</button>
          <button type="button" onClick={onConfirm} disabled={busy} style={{ ...outlineBtn(isMobile, false), border: "none", background: T.red, color: T.surface }}>{busy ? "Revogando…" : "Revogar acesso"}</button>
        </div>
      </div>
    </div>
  );
}
