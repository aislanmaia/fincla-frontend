import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { handleApiError } from "../../../api/client";
import { listConnectorApps } from "../../../api/connector";
import { BottomSheet } from "../../components/BottomSheet.jsx";
import { UndoToast } from "../transactions/UndoToast.jsx";
import { CONTROL_H, RADIUS, SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { AppGuideBody, guideTitle } from "./AppGuides.jsx";
import { AI_APPS, buildMcpUrl, buildTiles, columnsFor, guideInsertAfter, visibleCount, COLLAPSE_FROM } from "./catalog.js";
import { ConnectionsList, RevokeDialog } from "./ConnectionsList.jsx";
import { CopyButton, MONO } from "./parts.jsx";
import { useConnectorGrants } from "./useConnectorGrants.js";

function Tile({ tile, selected, isMobile, onSelect }) {
  const { app, connected } = tile;
  const soon = app.mode === "soon";
  const key = app.mode === "key";
  return (
    <button type="button" data-testid={`app-tile-${app.id}`} disabled={soon} aria-expanded={soon ? undefined : selected} onClick={() => onSelect(app.id)}
      style={{
        textAlign: "left", display: "flex", flexDirection: "column", gap: SPACE[6], minWidth: 0, boxSizing: "border-box",
        padding: isMobile ? `${SPACE[12]}px ${SPACE[14]}px` : `${SPACE[14]}px ${SPACE[16]}px`,
        borderRadius: RADIUS.panel, color: T.ink, cursor: soon ? "default" : "pointer", opacity: soon ? 0.55 : 1,
        background: key ? T.purpleLight : T.surface,
        border: key ? `1px dashed ${T.purpleBorder}` : `1px solid ${selected ? T.ink : T.border}`,
        boxShadow: selected ? `0 0 0 1px ${T.ink}` : "none", // tokens-ok: anel de 1px que engrossa a borda do app escolhido sem mexer no layout
      }}>
      {!isMobile && (
        <span style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", width: "100%", gap: SPACE[6] }}>
          <span aria-hidden="true" style={{ ...TYPE.drawerSubtitle, ...(app.mono ? MONO : null), width: 36, height: 36, borderRadius: RADIUS.controlSm, background: key ? T.surface : T.grayLight, color: key ? T.purpleDark : T.inkMid, display: "flex", alignItems: "center", justifyContent: "center" }}>{app.logo ? <img src={app.logo} alt="" width={22} height={22} style={{ display: "block", borderRadius: RADIUS.controlSm }} /> : app.glyph}</span>{/* tokens-ok: glifo 36x36 da prancha, logo 22x22 dentro */}
          {connected && <span style={{ ...TYPE.chipLabel, color: T.greenDeep, background: T.greenLight, borderRadius: RADIUS.pill, padding: `${SPACE[2]}px ${SPACE[8]}px`, height: "fit-content", marginLeft: "auto" }}>Conectado</span>}
        </span>
      )}
      <span style={{ ...TYPE.drawerSubtitle, fontSize: 15 }}>{app.name}</span>{/* tokens-ok: 15 = nome do app na prancha */}
      {/* Celular: "Conectado" SUBSTITUI a dica (a prancha tem 2 linhas por app); a dica cabe numa linha só. */}
      <span style={{ ...TYPE.rowMeta, color: isMobile && connected ? T.greenDeep : key ? T.purpleDark : T.inkLight, ...(isMobile && connected ? TYPE.chipLabel : null), ...(isMobile ? { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } : null) }}>{isMobile && connected ? "Conectado" : soon ? "Em breve" : app.hint}</span>
    </button>
  );
}

function DesktopGuide({ tile, children, onClose }) {
  return (
    <section aria-label={guideTitle(tile.app)} style={{ gridColumn: "1 / -1", background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, padding: `${SPACE[20]}px ${SPACE[24]}px`, display: "flex", flexDirection: "column", gap: SPACE[14], minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: SPACE[12] }}>
        <h3 style={{ ...TYPE.cardTitle, color: T.ink, margin: 0 }}>{guideTitle(tile.app)}</h3>
        <button type="button" aria-label="Fechar guia" onClick={onClose} style={{ ...TYPE.button, width: CONTROL_H.sm, height: CONTROL_H.sm, border: "none", borderRadius: RADIUS.option, background: T.grayLight, color: T.inkMid, cursor: "pointer" }}>×</button>
      </div>
      {children}
    </section>
  );
}

/**
 * "Apps de IA" (aba Integrações): grade de apps, guia de conexão e lista de conexões do conector MCP.
 *
 * Props de teste/composição: `catalog` (lista de apps; padrão `AI_APPS`) e `mcpUrl`.
 * `live` falso (mock/sem organização) não chama a API.
 */
export function AiAppsSection({ isMobile = false, organizationId = null, live = true, catalog = AI_APPS, mcpUrl: mcpUrlProp }) {
  const mcpUrl = useMemo(() => mcpUrlProp ?? buildMcpUrl(), [mcpUrlProp]);
  const data = useConnectorGrants(live);
  const { grants, personalKeysAllowed, status } = data;
  const [selectedId, setSelectedId] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState("");
  const [revoking, setRevoking] = useState(null);
  const [revokeError, setRevokeError] = useState("");
  const [toast, setToast] = useState(null);

  const columns = columnsFor(isMobile);
  // "Conectados primeiro" é decidido ao carregar e quando o guia fecha; nunca com o usuário no meio de uma ação
  // (abrir guia, pausar, revogar, gerar chave), senão a grade pula debaixo do dedo.
  const [frozenFirst, setFrozenFirst] = useState(null);
  // Apps com cadastro próprio (Muse). Falha ou ausência = sem cartão.
  const [remoteApps, setRemoteApps] = useState({});
  useEffect(() => {
    if (!live) return undefined;
    let off = false;
    Promise.resolve().then(() => listConnectorApps()).then((res) => {
      if (!off) setRemoteApps(Object.fromEntries((res?.items ?? []).map((a) => [a.key, a])));
    }).catch(() => { if (!off) setRemoteApps({}); });
    return () => { off = true; };
  }, [live]);
  const remoteKeys = useMemo(() => new Set(Object.keys(remoteApps)), [remoteApps]);
  const tiles = useMemo(() => buildTiles(grants, personalKeysAllowed, catalog, frozenFirst, remoteKeys), [grants, personalKeysAllowed, catalog, frozenFirst, remoteKeys]);
  const latestTiles = useRef(tiles);
  latestTiles.current = tiles;
  useEffect(() => {
    if (status !== "ready" || selectedId !== null) return;
    setFrozenFirst(new Set(latestTiles.current.filter((t) => t.connected).map((t) => t.app.id)));
  }, [status, selectedId]);
  const searching = query.trim().length > 0;
  const filtered = searching ? tiles.filter((t) => t.app.name.toLowerCase().includes(query.trim().toLowerCase())) : tiles;
  const shown = searching ? filtered : filtered.slice(0, visibleCount(filtered.length, isMobile, expanded));
  const collapsible = tiles.length >= COLLAPSE_FROM;
  const selectedTile = tiles.find((t) => t.app.id === selectedId) ?? null;
  const selectedIndex = shown.findIndex((t) => t.app.id === selectedId);
  const insertAfter = isMobile ? -1 : guideInsertAfter(selectedIndex, shown.length, columns);

  const notify = useCallback((label) => setToast({ id: Date.now(), label }), []);
  const select = (id) => setSelectedId((cur) => (cur === id ? null : id));
  const seeList = () => document.getElementById("ai-apps-connections")?.scrollIntoView?.({ behavior: "smooth", block: "start" });

  const togglePause = async (grant) => {
    const pause = grant.status !== "paused";
    setBusyId(grant.id);
    setActionError("");
    try {
      await data.setPaused(grant.id, pause);
      notify(pause ? `${grant.app_name} pausado. Retome quando quiser.` : `${grant.app_name} retomado.`);
    } catch (e) {
      setActionError(handleApiError(e));
    } finally {
      setBusyId(null);
    }
  };

  const toggleWrite = async (grant, enabled) => {
    setBusyId(grant.id);
    setActionError("");
    try {
      await data.setWriteEnabled(grant.id, enabled);
      notify(enabled ? `Edição liberada para ${grant.app_name}.` : `${grant.app_name} agora só vê. Vale já na próxima chamada.`);
    } catch (e) {
      setActionError(handleApiError(e));
    } finally {
      setBusyId(null);
    }
  };

  const confirmRevoke = async () => {
    if (!revoking) return;
    setBusyId(revoking.id);
    setRevokeError("");
    try {
      await data.revoke(revoking.id);
      notify(`Acesso de ${revoking.app_name} revogado.`);
      setRevoking(null);
    } catch (e) {
      setRevokeError(handleApiError(e));
    } finally {
      setBusyId(null);
    }
  };

  const guideBody = selectedTile && (
    <AppGuideBody tile={selectedTile} remoteApp={remoteApps[selectedTile.app.requires]} mcpUrl={mcpUrl} isMobile={isMobile} organizationId={organizationId} onKeyCreated={() => data.reload({ silent: true })} onSeeList={seeList} />
  );

  const cells = [];
  shown.forEach((tile, i) => {
    cells.push(<Tile key={tile.app.id} tile={tile} selected={tile.app.id === selectedId} isMobile={isMobile} onSelect={select} />);
    if (i === insertAfter && selectedTile) {
      cells.push(<DesktopGuide key={`guide-${selectedTile.app.id}`} tile={selectedTile} onClose={() => setSelectedId(null)}>{guideBody}</DesktopGuide>);
    }
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[14], minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: SPACE[12], flexWrap: "wrap" }}>
        <div>
          <h2 style={{ ...TYPE.cardTitle, color: T.ink, margin: 0 }}>Apps de IA</h2>
          <p style={{ ...TYPE.support, color: T.inkLight, margin: `${SPACE[2]}px 0 0` }}>Use o Fincla dentro do assistente que você já usa. Escolha um app para ver como conectar.</p>
        </div>
        {!isMobile && (
          <div style={{ display: "flex", alignItems: "center", gap: SPACE[8], ...TYPE.support, color: T.inkLight }}>
            Endereço:
            <code style={{ ...MONO, color: T.ink, background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.option, padding: `${SPACE[6]}px ${SPACE[10]}px` }}>{mcpUrl}</code>
            <CopyButton text={mcpUrl} ariaLabel="Copiar endereço do conector" />
          </div>
        )}
      </div>

      {collapsible && expanded && (
        <input type="search" aria-label="Buscar app" placeholder="Buscar app" value={query} onChange={(e) => setQuery(e.target.value)}
          style={{ ...(isMobile ? TYPE.inputMobile : TYPE.input), height: isMobile ? CONTROL_H.xl : CONTROL_H.md, padding: `0 ${SPACE[12]}px`, borderRadius: RADIUS.control, border: `1px solid ${T.border}`, background: T.surface, color: T.ink, boxSizing: "border-box", width: "100%" }} />
      )}

      <div data-testid="app-grid" style={{ display: "grid", gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: isMobile ? SPACE[10] : SPACE[12] }}>
        {cells}
      </div>
      {searching && shown.length === 0 && <p style={{ ...TYPE.support, color: T.inkLight, margin: 0 }}>Nenhum app encontrado.</p>}

      {collapsible && (
        <button type="button" onClick={() => { setExpanded((v) => !v); setQuery(""); }} style={{ ...TYPE.link, alignSelf: "flex-start", minHeight: isMobile ? CONTROL_H.lg : undefined, background: "none", border: "none", padding: 0, color: T.blue, cursor: "pointer" }}>
          {expanded ? "Mostrar menos" : `Ver todos os apps (${tiles.length})`}
        </button>
      )}

      {status === "loading" && <p role="status" style={{ ...TYPE.support, color: T.inkLight, margin: 0 }}>Carregando conexões…</p>}
      {status === "error" && (
        <div role="alert" style={{ background: T.redLight, border: `1px solid ${T.redBorder}`, borderRadius: RADIUS.chip, padding: `${SPACE[12]}px ${SPACE[14]}px`, display: "flex", alignItems: "center", gap: SPACE[12], flexWrap: "wrap", ...TYPE.support, color: T.redDeep }}>
          <span style={{ flex: 1 }}>Não foi possível carregar as conexões. {data.error}</span>
          <button type="button" onClick={() => data.reload()} style={{ ...TYPE.buttonSm, height: isMobile ? CONTROL_H.lg : CONTROL_H.sm, padding: `0 ${SPACE[12]}px`, borderRadius: RADIUS.option, border: `1.5px solid ${T.redBorder}`, background: T.surface, color: T.redDeep, cursor: "pointer" }}>Tentar de novo</button>
        </div>
      )}
      {status === "ready" && (
        <>
          {actionError && <p role="alert" style={{ ...TYPE.support, color: T.red, margin: 0 }}>{actionError}</p>}
          <ConnectionsList grants={grants} removed={data.revoked} busyId={busyId} onToggleWrite={toggleWrite} onNotify={notify} onChanged={() => data.reload({ silent: true })} isMobile={isMobile} onTogglePause={togglePause} onRevoke={(g) => { setRevokeError(""); setRevoking(g); }} />
        </>
      )}

      <p style={{ ...TYPE.support, color: T.inkLight, margin: 0 }}>A aprovação de cada ação é configurada no app externo (no Claude: Configurações → Conectores → Fincla → permissões). Revogar aqui já basta para bloquear o acesso.</p>
      <p style={{ ...TYPE.support, color: T.inkLight, margin: 0 }}>
        <strong style={{ color: T.amberDeep }}>Não conecte a robôs que outras pessoas usam.</strong> Para bloquear de vez, revogue aqui: o acesso para na hora, mesmo que o Fincla continue aparecendo no app.
      </p>

      {isMobile && selectedTile && (
        <BottomSheet title={guideTitle(selectedTile.app)} onClose={() => setSelectedId(null)} testIdPrefix="guide-sheet" trapFocus>
          <div style={{ padding: `0 ${SPACE[16]}px ${SPACE[24]}px` }}>{guideBody}</div>
        </BottomSheet>
      )}
      {revoking && <RevokeDialog grant={revoking} busy={busyId === revoking.id} error={revokeError} isMobile={isMobile} onCancel={() => setRevoking(null)} onConfirm={confirmRevoke} />}
      <UndoToast toast={toast} variant="cards" isMobile={isMobile} onDismiss={() => setToast(null)} />
    </div>
  );
}
