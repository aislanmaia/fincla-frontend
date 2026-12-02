import React, { useCallback, useEffect, useRef, useState } from "react";
import { ClientAccountStrip } from "../features/clientView/ClientAccountStrip.jsx";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

import { useFocusTrap } from "./useFocusTrap.js";
import { T } from "../tokens";
import { G } from "../typography";
import { SAFE_LEFT, SAFE_RIGHT, SAFE_TOP } from "../layouts/safeArea.js";

/**
 * Painel lateral à direita, sobre a tela, sem tirar a pessoa dela.
 *
 * PORTALIZADO no `body`: um ancestral com `transform` (animação de entrada das telas) viraria o bloco de contenção
 * do `position: fixed` e prenderia o painel dentro do card. Foco preso enquanto aberto (e devolvido ao gatilho ao
 * fechar), Esc, ✕ e o fundo fecham. O corpo rola por dentro; o rodapé fica fixo embaixo.
 *
 * `fullScreen` ocupa a tela inteira (celular). Quem decide o limite é quem usa: o painel de exportação usa 700 px.
 * Em tela cheia o cabeçalho e o rodapé respeitam a área segura do aparelho (entalhe e barra de gestos), como os
 * outros painéis em tela cheia do app; a altura vem do contêiner fixo (`inset: 0`), nunca de `vh`.
 *
 * `width` é a largura máxima em px (número) ou uma expressão CSS pronta (string, ex.: `min(100%, clamp(…))`), para
 * o painel que cresce com a tela. Sem `footer`, o próprio conteúdo põe as ações onde quiser.
 *
 * `view` troca o que o painel mostra sem desmontá-lo (ex.: os passos ↔ a prévia): a cada troca o foco volta ao
 * painel, para não ficar num controle que saiu da tela, e a rolagem do corpo volta ao topo. `closeIcon` troca o ✕
 * (ex.: uma seta de "voltar").
 *
 * Movimento (P2): entra pela direita e o fundo esmaece junto (transição CSS em `animations.jsx`); Esc, ✕ e fundo
 * pedem a saída, que dura 200 ms e só então chama `onClose` (por TIMER, nunca por `onTransitionEnd`, que não é
 * garantido). Quem fecha para navegar chama o próprio `onClose` direto: animar a saída sobre a troca de tela é ruído.
 *
 * `exitAnimation={false}` fecha na hora: para quando o `onClose` não desmonta o painel (ex.: "voltar" de uma prévia).
 *
 * `appearance="card"` é a gaveta de cartão da prancha de avisos: borda, cantos de 16 px à esquerda, sombra, título
 * de 20 px com `subtitle` logo abaixo e o ✕ num quadrado de 40 px com borda. `hideHeader` tira o topo (o detalhe
 * traz o próprio "‹ Avisos"); o diálogo segue com nome pelo `ariaLabel`.
 *
 * `appearance="panel"` é o casco do painel de Nova transação (só a APARÊNCIA; o movimento é o do `SideDrawer`, rápido):
 * altura toda, sem cantos arredondados, só a borda esquerda, sombra `T.dark`, fundo escurecido azulado (0.18), topo de
 * 50 px com a linha embaixo, título de 16 px/800 com `subtitle` logo abaixo e o ✕ de 16 px sem caixa.
 */
const EXIT_MS = 200;
const PANEL_SCRIM = "rgba(15,23,35,0.18)";

export function SideDrawer({
  title,
  ariaLabel = title,
  onClose,
  width = 820,
  fullScreen = false,
  footer = null,
  closeLabel = "Fechar",
  closeIcon: CloseIcon = X,
  testId = "side-drawer",
  view = null,
  appearance = "plain",
  subtitle = null,
  hideHeader = false,
  exitAnimation = true,
  /** Alvo mínimo do ✕ em px (cartões: 44, T93). Sem a prop o ✕ é o de sempre (40 na gaveta de cartão). */
  closeSize = null,
  /** `"entry"` | `"change"`: a janela GRAVA; na visão do cliente mostra a faixa de identificação (R11). */
  writes = null,
  children,
}) {
  const panelRef = useRef(null);
  const bodyRef = useRef(null);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const timerRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const exitAnimationRef = useRef(exitAnimation);
  exitAnimationRef.current = exitAnimation;
  useFocusTrap(panelRef, true);

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    if (!exitAnimationRef.current) {
      onCloseRef.current();
      return;
    }
    closingRef.current = true;
    setClosing(true);
    timerRef.current = window.setTimeout(() => {
      onCloseRef.current();
      // Se quem chama não desmontou o painel (ex.: voltar da prévia), ele volta ao estado aberto.
      closingRef.current = false;
      setClosing(false);
    }, EXIT_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") requestClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [requestClose]);

  useEffect(() => {
    panelRef.current?.focus();
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [view]);

  const card = appearance === "card";
  const panel = appearance === "panel";

  return createPortal(
    <div
      data-testid={`${testId}-backdrop`}
      className="fincla-drawer-backdrop"
      data-state={closing ? "closing" : "open"}
      onClick={requestClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        background: panel ? PANEL_SCRIM : "rgba(15,15,13,.35)",
        display: "flex",
        justifyContent: "flex-end",
        alignItems: "stretch",
      }}
    >
      <div
        ref={panelRef}
        className="fincla-drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        tabIndex={-1}
        data-testid={testId}
        data-full-screen={fullScreen ? "true" : undefined}
        onClick={(event) => event.stopPropagation()}
        style={{
          ...G,
          background: T.surface,
          width: fullScreen ? "100%" : typeof width === "number" ? `min(100%, ${width}px)` : width,
          height: "100%",
          boxSizing: "border-box",
          // Aparelho deitado: o painel encosta na borda direita (e a tela cheia, nas duas); o fundo sangra, o conteúdo recua.
          paddingRight: SAFE_RIGHT,
          ...(fullScreen ? { paddingLeft: SAFE_LEFT } : {}),
          boxShadow: fullScreen ? "none" : panel ? T.dark : card ? "0 16px 48px rgba(0,0,0,0.10)" : T.lg,
          ...(panel ? { borderLeft: `1px solid ${T.border}` } : {}),
          ...(card ? { border: `1px solid ${T.border}`, borderRadius: "16px 0 0 16px", overflow: "hidden" } : {}),
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
          outline: "none",
          // Nos 200 ms da saída o painel não é mais alvo: um 2º toque em "Salvar" não dispara de novo.
          pointerEvents: closing ? "none" : undefined,
        }}
      >
        {hideHeader ? null : panel ? (
          <div
            data-testid={`${testId}-header`}
            style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 50, padding: "0 0 0 20px", borderBottom: `1px solid ${T.border}`, flex: "none", boxSizing: "border-box" }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2 style={{ ...G, margin: 0, fontSize: 16, fontWeight: 800, color: T.ink }}>{title}</h2>
              {subtitle ? <span style={{ ...G, display: "block", fontSize: 12, lineHeight: "15px", color: T.inkLight }}>{subtitle}</span> : null}
            </div>
            <button
              type="button"
              aria-label={closeLabel}
              onClick={requestClose}
              style={{ alignSelf: "stretch", flex: "none", border: 0, background: "none", cursor: "pointer", color: T.inkLight, display: "flex", alignItems: "flex-start", padding: "14px 16px 0", ...(closeSize ? { minWidth: closeSize, minHeight: closeSize } : null) }}
            >
              <CloseIcon size={16} />
            </button>
          </div>
        ) : card ? (
          <div
            data-testid={`${testId}-header`}
            style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "24px 28px 0", flex: "none" }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2 style={{ ...G, margin: 0, fontSize: 20, fontWeight: 700, color: T.ink }}>{title}</h2>
              {subtitle ? <span style={{ ...G, display: "block", fontSize: 13, lineHeight: "17px", color: T.inkLight }}>{subtitle}</span> : null}
            </div>
            <button
              type="button"
              aria-label={closeLabel}
              onClick={requestClose}
              style={{ width: closeSize ?? 40, height: closeSize ?? 40, flex: "none", border: `1px solid ${T.border}`, borderRadius: 10, background: T.surface, cursor: "pointer", color: T.inkMid, display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}
            >
              <CloseIcon size={18} />
            </button>
          </div>
        ) : (
          <div
            data-testid={`${testId}-header`}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              padding: "16px 20px",
              ...(fullScreen ? { paddingTop: `calc(16px + ${SAFE_TOP})` } : {}),
              borderBottom: `1px solid ${T.border}`,
              flex: "none",
            }}
          >
            <h2 style={{ ...G, margin: 0, fontSize: 16, fontWeight: 700, color: T.ink }}>{title}</h2>
            <button
              type="button"
              aria-label={closeLabel}
              onClick={requestClose}
              style={{ border: 0, background: "none", cursor: "pointer", color: T.inkMid, display: "flex", padding: 4, ...(closeSize ? { minWidth: closeSize, minHeight: closeSize, alignItems: "center", justifyContent: "center" } : null) }}
            >
              <CloseIcon size={18} />
            </button>
          </div>
        )}
        {writes ? <ClientAccountStrip kind={writes} /> : null}
        <div
          ref={bodyRef}
          data-testid={`${testId}-body`}
          className="fincla-scroll"
          style={{ flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", padding: panel ? (hideHeader ? 20 : "18px 20px") : card ? (hideHeader ? "24px 28px" : "18px 28px 24px") : 20 }}
        >
          {children}
        </div>
        {footer && (
          <div
            data-testid={`${testId}-footer`}
            style={{
              padding: "14px 20px",
              ...(fullScreen ? { paddingBottom: "calc(14px + env(safe-area-inset-bottom, 0px))" } : {}),
              borderTop: `1px solid ${T.border}`,
              display: "flex",
              gap: 8,
              flex: "none",
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
