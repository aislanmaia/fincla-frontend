import React from "react";
import { createPortal } from "react-dom";

import { T } from "../tokens";

/** Acima da barra do celular (30), da barra de abas (40) e de todo o conteúdo da tela; abaixo das folhas e gavetas (60). */
export const ANCHORED_MENU_Z = 50;
const GAP = 6; // folga entre o gatilho e o menu
const MARGIN = 8; // folga até a borda da tela

/**
 * Menu aberto por um gatilho, renderizado em PORTAL no `body` e preso à tela (`position: fixed`).
 *
 * Por que portal: dentro da tela o menu vive no contexto de empilhamento do cabeçalho (animação de entrada,
 * barra que encolhe), e o cartão da lista, irmão seguinte, pintava POR CIMA dele — `z-index` dentro de um
 * contexto não vence um irmão de fora. No `body` ele compete só com as outras camadas do app.
 *
 * Por que fecha ao rolar (como um menu nativo): a posição é medida na abertura; se a tela rola por baixo, o
 * menu ficaria parado no ar, descolado do gatilho. Rolar DENTRO do menu não fecha. Também fecha ao redimensionar,
 * ao tocar fora (o gatilho trata o próprio toque) e no Esc.
 *
 * `ignoreRef` = área extra cujo toque NÃO fecha (ex.: o gatilho vizinho, que troca de menu sozinho).
 * `anchorRef` = o gatilho; alinha a borda direita do menu à dele (e prende à tela).
 */
export function AnchoredMenu({ anchorRef, onClose, width, menuRef: externalRef = null, ignoreRef = null, children, style = {}, ...rest }) {
  const innerRef = React.useRef(null);
  const menuRef = externalRef ?? innerRef;
  // Medida UMA vez, na montagem (o gatilho já existe): o menu nasce no lugar certo, sem um 1º quadro fora dele.
  const [pos] = React.useState(() => {
    const r = anchorRef.current?.getBoundingClientRect();
    if (!r) return { top: MARGIN, left: MARGIN };
    return { top: r.bottom + GAP, left: Math.max(MARGIN, Math.min(r.right - width, window.innerWidth - width - MARGIN)) };
  });

  React.useEffect(() => {
    const onPointerDown = (e) => {
      if (menuRef.current?.contains(e.target) || anchorRef.current?.contains(e.target) || ignoreRef?.current?.contains(e.target)) return;
      onClose();
    };
    const onKeyDown = (e) => { if (e.key === "Escape") onClose(); };
    const onScroll = (e) => { if (menuRef.current?.contains(e.target)) return; onClose(); };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onClose);
    };
  }, [anchorRef, menuRef, ignoreRef, onClose]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div ref={menuRef} role="menu" {...rest}
      style={{ position: "fixed", top: pos.top, left: pos.left, zIndex: ANCHORED_MENU_Z, width, boxSizing: "border-box",
        maxWidth: `calc(100vw - ${MARGIN * 2}px)`, background: T.surface, border: `1px solid ${T.border}`, ...style }}>
      {children}
    </div>,
    document.body,
  );
}
