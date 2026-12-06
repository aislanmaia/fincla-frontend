import { useState } from "react";

import { BottomSheet } from "../../components/BottomSheet.jsx";
import { Switch } from "../../components/Switch.jsx";
import { CONTROL_H, RADIUS, SPACE, T } from "../../tokens.js";
import { G, TYPE } from "../../typography.js";
import { connectedOn, duplicateNameIds, formatLastUse, grantOrgs, hasWriteHistory, permissionLabel } from "./catalog.js";
import { WritesPanel } from "./WritesPanel.jsx";

const outlineBtn = (isMobile, danger) => ({
  ...TYPE.buttonSm, height: isMobile ? CONTROL_H.lg : CONTROL_H.sm, padding: `0 ${SPACE[12]}px`, borderRadius: RADIUS.option,
  border: `1.5px solid ${danger ? T.redBorder : T.border}`, background: T.surface, color: danger ? T.red : T.inkMid, cursor: "pointer", whiteSpace: "nowrap",
});

const statusText = (g) => (g.status === "paused" ? "pausado" : "ativo");
const statusColor = (g) => (g.status === "paused" ? T.amberInk : T.greenDeep);
const kindNote = (g) => (g.kind === "personal_key" && g.key_prefix ? `chave ${g.key_prefix}…` : null);

/** "Permitir edição": só aparece onde o usuário consentiu com escrita (ou já está ligada). Desligar vale na próxima chamada. */
function WriteSwitch({ grant, busy, onToggleWrite }) {
  if (!grant.write_enabled && !grant.can_enable_write) return null;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: SPACE[8], ...TYPE.rowMeta, color: T.inkMid }}>
      <Switch checked={grant.write_enabled} disabled={busy} ariaLabel={`Permitir edição para ${grant.app_name}`} onChange={(v) => onToggleWrite(grant, v)} />
      Permitir edição
    </span>
  );
}

function GrantActions({ grant, busy, isMobile, onTogglePause, onRevoke }) {
  const paused = grant.status === "paused";
  return (
    <>
      <button type="button" disabled={busy} onClick={() => onTogglePause(grant)} style={outlineBtn(isMobile, false)}>{paused ? "Retomar" : "Pausar"}</button>
      <button type="button" disabled={busy} onClick={() => onRevoke(grant)} style={outlineBtn(isMobile, true)}>Revogar</button>
    </>
  );
}

function DesktopTable({ grants, busyId, onTogglePause, onRevoke, onToggleWrite, onNotify, onChanged }) {
  const [openId, setOpenId] = useState(null);
  const dups = duplicateNameIds(grants);
  const th = { ...TYPE.chipLabel, color: T.inkLight, textAlign: "left", padding: `${SPACE[10]}px ${SPACE[12]}px` };
  const td = { ...TYPE.support, color: T.ink, padding: `${SPACE[14]}px ${SPACE[12]}px`, verticalAlign: "top" };
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr><th style={th}>App</th><th style={th}>Organizações</th><th style={th}>Pode</th><th style={th}>Último uso</th><th style={{ ...th, textAlign: "right" }}>Ações</th></tr>
        </thead>
        <tbody>
          {grants.map((g) => [
            <tr key={g.id} data-testid={`grant-${g.id}`} style={{ borderTop: `1px solid ${T.border}` }}>
              <td style={{ ...td, ...TYPE.rowName }}>{g.app_name} <span style={{ ...TYPE.rowMeta, color: statusColor(g) }}>· {statusText(g)}</span>
                {dups.has(g.id) && <div style={{ ...TYPE.rowMeta, color: T.inkGhost }}>conectado em {connectedOn(g)}</div>}
                {kindNote(g) && <div style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{kindNote(g)}</div>}
                {hasWriteHistory(g) && (
                  <button type="button" aria-expanded={openId === g.id} onClick={() => setOpenId(openId === g.id ? null : g.id)} style={{ ...TYPE.link, display: "block", background: "none", border: "none", padding: 0, color: T.blue, cursor: "pointer" }}>
                    {openId === g.id ? "Esconder escritas" : "Escritas recentes"}
                  </button>
                )}
              </td>
              <td style={td}>{grantOrgs(g)}</td>
              <td style={td}>{permissionLabel(g.scopes)}<div><WriteSwitch grant={g} busy={busyId === g.id} onToggleWrite={onToggleWrite} /></div></td>
              <td style={{ ...td, color: T.inkLight }}>{formatLastUse(g.last_used_at)}</td>
              <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap" }}>
                <span style={{ display: "inline-flex", gap: SPACE[8] }}>
                  <GrantActions grant={g} busy={busyId === g.id} isMobile={false} onTogglePause={onTogglePause} onRevoke={onRevoke} />
                </span>
              </td>
            </tr>,
            openId === g.id && (
              <tr key={`${g.id}-writes`} data-testid={`writes-row-${g.id}`}>
                <td colSpan={5} style={{ padding: `${SPACE[4]}px ${SPACE[20]}px ${SPACE[16]}px`, background: T.surfaceHov }}>
                  <WritesPanel grantId={g.id} appName={g.app_name} onNotify={onNotify} onChanged={onChanged} />
                </td>
              </tr>
            ),
          ])}
        </tbody>
      </table>
    </div>
  );
}

function MobileRows({ grants, onOpen }) {
  const dups = duplicateNameIds(grants);
  return (
    <div>
      {grants.map((g, i) => (
        <button key={g.id} type="button" data-testid={`grant-${g.id}`} onClick={() => onOpen(g)}
          style={{ ...G, width: "100%", minHeight: 60, display: "flex", alignItems: "center", gap: SPACE[10], padding: `${SPACE[8]}px ${SPACE[16]}px`, border: "none", borderTop: i ? `1px solid ${T.border}` : "none", background: T.surface, textAlign: "left", cursor: "pointer", color: T.ink }}>
          <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: SPACE[2] }}>
            <span style={{ ...TYPE.rowName, fontSize: 15 }}>{g.app_name}{g.status === "paused" && <span style={{ ...TYPE.rowMeta, color: statusColor(g) }}> · pausado</span>}</span>{/* tokens-ok: 15 = rowTextSheet, nome em linha no celular */}
            <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{grantOrgs(g)} · {permissionLabel(g.scopes)} · {formatLastUse(g.last_used_at)}{dups.has(g.id) ? ` · conectado em ${connectedOn(g)}` : ""}</span>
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
export function ConnectionsList({ grants, removed = [], busyId, isMobile, onTogglePause, onRevoke, onToggleWrite, onNotify, onChanged }) {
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
          <DesktopTable grants={grants} busyId={busyId} onTogglePause={onTogglePause} onRevoke={onRevoke} onToggleWrite={onToggleWrite} onNotify={onNotify} onChanged={onChanged} />
        )}
      </div>
      {detail && (
        <BottomSheet title={detail.app_name} onClose={() => setDetailId(null)} testIdPrefix="grant-sheet" trapFocus>
          <div style={{ display: "flex", flexDirection: "column", gap: SPACE[12], padding: `0 ${SPACE[16]}px ${SPACE[24]}px` }}>
            <dl style={{ ...TYPE.rowText, margin: 0, color: T.ink, display: "grid", gridTemplateColumns: "auto 1fr", columnGap: SPACE[12], rowGap: SPACE[4] }}>
              <dt style={{ color: T.inkLight }}>Organizações</dt><dd style={{ margin: 0 }}>{grantOrgs(detail)}</dd>
              <dt style={{ color: T.inkLight }}>Pode</dt><dd style={{ margin: 0 }}>{permissionLabel(detail.scopes)}</dd>
              <dt style={{ color: T.inkLight }}>Último uso</dt><dd style={{ margin: 0 }}>{formatLastUse(detail.last_used_at)}</dd>
              <dt style={{ color: T.inkLight }}>Conectado em</dt><dd style={{ margin: 0 }}>{connectedOn(detail)}</dd>
              <dt style={{ color: T.inkLight }}>Situação</dt><dd style={{ margin: 0, color: statusColor(detail) }}>{statusText(detail)}</dd>
            </dl>
            <WriteSwitch grant={detail} busy={busyId === detail.id} onToggleWrite={onToggleWrite} />
            <div style={{ display: "flex", gap: SPACE[8] }}>
              <GrantActions grant={detail} busy={busyId === detail.id} isMobile onTogglePause={onTogglePause} onRevoke={(g) => { setDetailId(null); onRevoke(g); }} />
            </div>
            {hasWriteHistory(detail) && <WritesPanel grantId={detail.id} appName={detail.app_name} isMobile onNotify={onNotify} onChanged={onChanged} />}
          </div>
        </BottomSheet>
      )}
      <RemovedConnections removed={removed} isMobile={isMobile} onNotify={onNotify} onChanged={onChanged} />
    </section>
  );
}

/**
 * "Conexões removidas" (nesta sessão): depois de revogar, o que o app alterou continua visível e desfazível.
 * A API só lista conexões ativas; o histórico de escritas segue acessível pelo id da conexão.
 */
function RemovedConnections({ removed, isMobile, onNotify, onChanged }) {
  const [openId, setOpenId] = useState(null);
  const dups = duplicateNameIds(removed);
  if (!removed.length) return null;
  return (
    <div data-testid="removed-connections" style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, padding: `${SPACE[12]}px ${SPACE[16]}px`, display: "flex", flexDirection: "column", gap: SPACE[8] }}>
      <h3 style={{ ...TYPE.rowName, color: T.ink, margin: 0 }}>Conexões removidas</h3>
      {removed.map((g) => (
        <div key={g.id} style={{ display: "flex", flexDirection: "column", gap: SPACE[8], borderTop: `1px solid ${T.border}`, paddingTop: SPACE[8] }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[12], flexWrap: "wrap" }}>
            <span style={{ ...TYPE.rowText, color: T.inkMid }}>{g.app_name}{dups.has(g.id) ? ` (conectado em ${connectedOn(g)})` : ""} · acesso revogado · {g.undoable_writes > 0 ? `${g.undoable_writes} ${g.undoable_writes === 1 ? "alteração" : "alterações"} para desfazer` : "Nada para desfazer"}</span>
            <button type="button" aria-expanded={openId === g.id} onClick={() => setOpenId(openId === g.id ? null : g.id)} style={{ ...TYPE.link, minHeight: isMobile ? CONTROL_H.lg : undefined, background: "none", border: "none", padding: 0, color: T.blue, cursor: "pointer" }}>
              {openId === g.id ? "Esconder" : "Ver o que este app alterou"}
            </button>
          </div>
          {openId === g.id && <WritesPanel grantId={g.id} appName={g.app_name} isMobile={isMobile} onNotify={onNotify} onChanged={onChanged} />}
        </div>
      ))}
    </div>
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
