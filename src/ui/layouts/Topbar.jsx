import React, { useState, useEffect, useRef } from "react";
import { Search, Plus, Bell, ChevronRight } from "lucide-react";
import { T } from "../tokens";
import { DESKTOP_PAD_X, DESKTOP_TOPBAR_HEIGHT } from "./mainScroll.js";
import { G } from "../typography";
import { SAFE_RIGHT } from "./safeArea.js";
import { useClientView } from "../features/clientView/clientViewContext.js";
import {
  getDisplayName,
  getInitials,
} from "../features/auth/userDisplay.js";

// Sino de notificações: mantido como componente à parte para reativar quando
// existir um sistema de alertas de verdade. Hoje ele não abria nada (issue #84)
// — um botão que não responde é pior que a ausência do botão — então ficou
// fora da árvore renderizada. Para religar: implementar a fonte de dados de
// notificações (endpoint + contagem de não lidas) e um dropdown/painel que o
// clique abra, então voltar a renderizar <NotificationsBell /> no lugar de
// onde ele foi retirado no JSX do Topbar.
function NotificationsBell() {
  return (
    <button
      // `type` e `aria-label` ficam AQUI e não em quem religar: sem `type`, o
      // default do React é `submit`, e sem nome acessível o ponto vermelho de
      // "há algo novo" é invisível para leitor de tela. Estacionado sem esses
      // dois, o componente devolveria os defeitos junto quando voltasse.
      type="button"
      aria-label="Notificações"
      style={{
        background: T.bg,
        border: `1px solid ${T.border}`,
        borderRadius: 8,
        padding: "8px",
        cursor: "pointer",
        position: "relative",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
      onMouseEnter={(e) => (e.currentTarget.style.background = T.grayLight)}
      onMouseLeave={(e) => (e.currentTarget.style.background = T.bg)}
    >
      <Bell size={14} color={T.ink} />
      <div
        style={{
          position: "absolute",
          top: 5,
          right: 5,
          width: 6,
          height: 6,
          borderRadius: "50%",
          background: T.red,
          border: `1.5px solid ${T.surface}`,
        }}
      />
    </button>
  );
}

/** Topo do computador. No celular o topo é o `MobileTopBar`. */
export function Topbar({ onNew, onNav, page: _page, user, newDisabled = false }) {
  const { isClientView } = useClientView();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQ, setCmdQ] = useState("");
  const cmdRef = useRef(null);
  useEffect(() => {
    const h = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setCmdOpen(true);
        setCmdQ("");
      }
      if (e.key === "Escape") setCmdOpen(false);
    };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, []);
  useEffect(() => {
    if (cmdOpen && cmdRef.current) cmdRef.current.focus();
  }, [cmdOpen]);

  const CMD_ITEMS = [
    { group: "Navegar", icon: "📊", label: "Visão Geral", action: () => { onNav && onNav("dashboard"); setCmdOpen(false); } },
    { group: "Navegar", icon: "💸", label: "Transações", action: () => { onNav && onNav("transactions"); setCmdOpen(false); } },
    { group: "Navegar", icon: "💳", label: "Cartões", action: () => { onNav && onNav("cards"); setCmdOpen(false); } },
    { group: "Navegar", icon: "📈", label: "Relatórios", action: () => { onNav && onNav("reports"); setCmdOpen(false); } },
    { group: "Navegar", icon: "🎯", label: "Metas", action: () => { onNav && onNav("goals"); setCmdOpen(false); } },
    { group: "Navegar", icon: "📋", label: "Orçamentos", action: () => { onNav && onNav("budgets"); setCmdOpen(false); } },
    { group: "Navegar", icon: "🔄", label: "Recorrências", action: () => { onNav && onNav("recurring"); setCmdOpen(false); } },
    { group: "Navegar", icon: "⚙️", label: "Configurações", action: () => { onNav && onNav("profile"); setCmdOpen(false); } },
    { group: "Ação", icon: "✚", label: "Nova transação", action: () => { if (!newDisabled) onNew?.(); setCmdOpen(false); } },
  ];
  // Na visão do cliente não há Configurações (o Perfil não é do consultor ver).
  const shownItems = isClientView ? CMD_ITEMS.filter((i) => i.label !== "Configurações") : CMD_ITEMS;
  const filtered = cmdQ.trim()
    ? shownItems.filter((i) => i.label.toLowerCase().includes(cmdQ.toLowerCase()))
    : shownItems;
  const grouped = filtered.reduce((a, i) => {
    if (!a[i.group]) a[i.group] = [];
    a[i.group].push(i);
    return a;
  }, {});

  return (
    <>
      <div
        style={{
          height: DESKTOP_TOPBAR_HEIGHT,
          boxSizing: "border-box",
          borderBottom: `1px solid ${T.border}`,
          background: T.surface,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          // O menu lateral à esquerda já absorve o entalhe esquerdo; à direita a barra sangra e o avatar recua.
          padding: `0 calc(${DESKTOP_PAD_X}px + ${SAFE_RIGHT}) 0 ${DESKTOP_PAD_X}px`,
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              onClick={() => {
                setCmdOpen(true);
                setCmdQ("");
              }}
              style={{
                ...G,
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: T.bg,
                border: `1px solid ${T.border}`,
                borderRadius: 9,
                padding: "7px 14px",
                cursor: "text",
                width: 240,
                transition: "border-color 0.15s",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.borderColor = T.ink)}
              onMouseLeave={(e) => (e.currentTarget.style.borderColor = T.border)}
            >
              <Search size={12} color={T.inkMid} />
              <span style={{ ...G, fontSize: 12, color: T.inkMid, flex: 1, textAlign: "left" }}>Buscar ou navegar…</span>
              <span
                style={{
                  ...G,
                  // Piso de 11px (issue #104/#86): botão sem altura fixa nem
                  // overflow:hidden, então subir o tamanho do badge "⌘K" só
                  // deixa a pílula um pouco mais alta — sem corte de texto.
                  fontSize: 11,
                  color: T.inkGhost,
                  background: T.grayLight,
                  borderRadius: 5,
                  padding: "1px 6px",
                  fontFamily: "monospace",
                }}
              >
                ⌘K
              </span>
            </button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            onClick={onNew}
            disabled={newDisabled}
            style={{
              ...G,
              display: "flex",
              alignItems: "center",
              gap: 5,
              background: T.ink,
              color: "#fff",
              border: "none",
              borderRadius: 9,
              padding: "9px 16px",
              fontSize: 13,
              fontWeight: 700,
              cursor: newDisabled ? "default" : "pointer",
              opacity: newDisabled ? 0.55 : 1,
            }}
            onMouseEnter={(e) => { if (!newDisabled) e.currentTarget.style.opacity = "0.88"; }}
            onMouseLeave={(e) => { if (!newDisabled) e.currentTarget.style.opacity = "1"; }}
          >
            <Plus size={13} strokeWidth={2.5} /> Nova transação
          </button>
          {/* NotificationsBell fica fora daqui de propósito — ver comentário na definição do componente acima. */}
          <button
            type="button"
            disabled={isClientView}
            onClick={() => onNav && onNav("profile")}
            title={getDisplayName(user)}
            aria-label={`Conta de ${getDisplayName(user)}`}
            style={{
              width: 32,
              height: 32,
              borderRadius: 9999,
              background: user?.avatar_url
                ? "transparent"
                : isClientView ? `linear-gradient(135deg,${T.ink},${T.purple})` : `linear-gradient(135deg,${T.blue},${T.purple})`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 11,
              fontWeight: 800,
              color: "#fff",
              border: "none",
              cursor: isClientView ? "default" : "pointer",
              flexShrink: 0,
              padding: 0,
              overflow: "hidden",
            }}
            onMouseEnter={(e) => { if (!isClientView) e.currentTarget.style.opacity = "0.85"; }}
            onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
          >
            {user?.avatar_url ? (
              <img
                src={user.avatar_url}
                alt=""
                width={32}
                height={32}
                style={{ objectFit: "cover", display: "block" }}
              />
            ) : (
              getInitials(user)
            )}
          </button>
        </div>
      </div>
      {cmdOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(0,0,0,0.45)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "center",
            paddingTop: "15dvh",
          }}
          onClick={() => setCmdOpen(false)}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 520,
              background: T.surface,
              borderRadius: 16,
              boxShadow: "0 25px 60px rgba(0,0,0,0.2)",
              overflow: "hidden",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "14px 18px",
                borderBottom: `1px solid ${T.border}`,
              }}
            >
              <Search size={16} color={T.inkMid} />
              <input
                ref={cmdRef}
                value={cmdQ}
                onChange={(e) => setCmdQ(e.target.value)}
                placeholder="Buscar ou navegar…"
                style={{
                  ...G,
                  flex: 1,
                  border: "none",
                  outline: "none",
                  fontSize: 15,
                  color: T.ink,
                  background: "transparent",
                }}
              />
              <span
                style={{
                  ...G,
                  fontSize: 11,
                  color: T.inkGhost,
                  background: T.bg,
                  borderRadius: 6,
                  padding: "2px 8px",
                  fontFamily: "monospace",
                }}
              >
                ESC
              </span>
            </div>
            <div style={{ maxHeight: 360, overflowY: "auto", padding: "8px 0" }}>
              {Object.entries(grouped).map(([group, items]) => (
                <div key={group}>
                  <div
                    style={{
                      ...G,
                      // Piso de 11px: rótulo de grupo ("Navegar"/"Ação") do
                      // command palette, dentro de um <div> sem altura fixa
                      // nem overflow:hidden — subir o tamanho só aumenta o
                      // padding vertical percebido, não corta nada.
                      fontSize: 11,
                      fontWeight: 700,
                      color: T.inkMid,
                      textTransform: "uppercase",
                      letterSpacing: "0.08em",
                      padding: "8px 18px 4px",
                    }}
                  >
                    {group}
                  </div>
                  {items.map((item, i) => (
                    <button
                      key={i}
                      onClick={item.action}
                      style={{
                        ...G,
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: "10px 18px",
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = T.bg)}
                      onMouseLeave={(e) => (e.currentTarget.style.background = "none")}
                    >
                      <span style={{ fontSize: 16 }}>{item.icon}</span>
                      <span style={{ ...G, fontSize: 13, color: T.ink }}>{item.label}</span>
                      <ChevronRight size={12} color={T.inkGhost} style={{ marginLeft: "auto" }} />
                    </button>
                  ))}
                </div>
              ))}
              {filtered.length === 0 && (
                <div style={{ ...G, fontSize: 13, color: T.inkMid, textAlign: "center", padding: "24px" }}>
                  {`Nenhum resultado para "${cmdQ}"`}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
