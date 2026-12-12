import React from "react";
import { createPortal } from "react-dom";

import { T } from "../tokens";
import { SAFE_BOTTOM, SAFE_LEFT, SAFE_RIGHT, SAFE_TOP } from "../layouts/safeArea.js";

/** Acima da barra do celular (30), da barra de abas (40) e de todo o conteúdo da tela; abaixo das folhas e gavetas (60). */
export const ANCHORED_MENU_Z = 50;
const GAP = 6; // folga entre o gatilho e o menu
const MARGIN = 8; // folga até a borda da área segura
const ITEMS = '[role^="menuitem"]:not([disabled])';
const SCROLL_KEYS = ["PageUp", "PageDown", " ", "Spacebar"];

/**
 * Menu aberto por um gatilho, renderizado em PORTAL no `body` e preso à tela (`position: fixed`).
 *
 * Por que portal: dentro da tela o menu vive no contexto de empilhamento do cabeçalho (animação de entrada,
 * barra que encolhe), e o cartão da lista, irmão seguinte, pintava POR CIMA dele — `z-index` dentro de um
 * contexto não vence um irmão de fora. No `body` ele compete só com as outras camadas do app.
 *
 * Toque fora: uma camada transparente de tela cheia, logo abaixo do menu, ENGOLE o toque (fecha no `click` e o
 * barra ali). Fechar no `pointerdown` desmontaria a camada antes do `click`, que cairia na linha de baixo.
 *
 * Rolagem: o menu é medido na abertura, então rolar por baixo o deixaria no ar. Mas só gesto do USUÁRIO fecha
 * (roda/toque/arrasto sobre a camada, ou tecla de rolagem fora do menu): o evento `scroll` também dispara sozinho
 * (a lista encolhe depois de trocar a densidade, o teclado do celular some) e não pode fechar o menu. Redimensionar
 * só fecha se a LARGURA mudou (girar o aparelho), não a altura (teclado, barra do navegador).
 *
 * Acessibilidade: o foco entra no item marcado (ou no primeiro); setas, Home e End percorrem os itens; Tab sai do
 * menu e fecha; Esc fecha. Em QUALQUER caminho de fechamento (inclusive a ação de um item e o toque fora), se o foco estava dentro
 * do menu (ou se perdeu para o body) ele volta ao gatilho.
 *
 * `scrim` põe o véu `T.scrim` na camada de toque fora (menus ⋯ dos Cartões, T56); sem ela a camada segue transparente.
 * `width` (px) é livre: 230 na caixa "Exibição", 300 nos menus ⋯, 360 no painel de período.
 *
 * `anchorRef` = o gatilho; alinha a borda direita do menu à dele. A posição respeita as áreas seguras do aparelho
 * (entalhe, barra de início): a caixa de referência é medida, então vale com ou sem recuos. Abre para baixo, ou
 * para cima se couber mais ali; a altura máxima é o espaço do lado escolhido e o menu rola por dentro.
 */
export function AnchoredMenu({ anchorRef, onClose, width, align = "right", scrim = false, menuRef: externalRef = null, children, style = {}, ...rest }) {
  const innerRef = React.useRef(null);
  const menuRef = externalRef ?? innerRef;
  const boxRef = React.useRef(null);
  const focusInsideRef = React.useRef(false);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;
  const [pos, setPos] = React.useState(null);

  // Medido UMA vez, antes de pintar (o gatilho já existe): o menu nasce no lugar certo.
  React.useLayoutEffect(() => {
    const a = anchorRef.current?.getBoundingClientRect();
    const box = boxRef.current?.getBoundingClientRect();
    const menu = menuRef.current;
    if (!a || !box || !menu) { setPos({ left: MARGIN, top: MARGIN, maxHeight: 0, maxWidth: undefined }); return; }
    const aLeft = a.left - box.left, aRight = a.right - box.left, aTop = a.top - box.top, aBottom = a.bottom - box.top;
    const below = box.height - aBottom - GAP - MARGIN;
    const above = aTop - GAP - MARGIN;
    const flipUp = menu.scrollHeight > below && above > below;
    const maxHeight = Math.max(0, flipUp ? above : below);
    const preferredLeft = align === "left" ? aLeft : aRight - width;
    const left = Math.max(MARGIN, Math.min(preferredLeft, box.width - width - MARGIN));
    setPos({ left, maxHeight, maxWidth: Math.max(0, box.width - 2 * MARGIN), ...(flipUp ? { bottom: box.height - aTop + GAP } : { top: aBottom + GAP }) });
  }, [anchorRef, menuRef, width, align]);

  const initialWidth = React.useRef(typeof window === "undefined" ? 0 : window.innerWidth);
  React.useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") { onCloseRef.current(); return; }
      // Tecla de rolagem com o foco FORA do menu (no gatilho, na página): a lista andaria por baixo do menu.
      if (SCROLL_KEYS.includes(e.key) && !menuRef.current?.contains(e.target)) onCloseRef.current();
    };
    const onResize = () => { if (window.innerWidth !== initialWidth.current) onCloseRef.current(); };
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, [menuRef]);

  // Foco: entra no menu quando ele já está no lugar e volta ao gatilho ao sair, venha o fechamento de onde vier.
  const placed = pos !== null;
  React.useEffect(() => {
    if (!placed) return;
    const items = [...(menuRef.current?.querySelectorAll(ITEMS) ?? [])];
    (items.find((el) => el.getAttribute("aria-checked") === "true") ?? items[0])?.focus({ preventScroll: true });
  }, [placed, menuRef]);
  React.useEffect(() => () => {
    // Tocar fora tira o foco do item (vai para o body) antes do `click` que fecha: "foco perdido" conta como "estava dentro".
    const active = document.activeElement;
    if (focusInsideRef.current || !active || active === document.body) anchorRef.current?.focus({ preventScroll: true });
  }, [anchorRef]);

  const onMenuKeyDown = (e) => {
    if (e.key === "Tab") { e.preventDefault(); onCloseRef.current(); return; }
    if (!["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "Home", "End"].includes(e.key)) return;
    const items = [...(menuRef.current?.querySelectorAll(ITEMS) ?? [])];
    if (!items.length) return;
    const index = items.indexOf(document.activeElement);
    const forward = e.key === "ArrowDown" || e.key === "ArrowRight";
    const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1
      : index === -1 ? (forward ? 0 : items.length - 1) : (index + (forward ? 1 : -1) + items.length) % items.length;
    e.preventDefault();
    items[next].focus();
  };

  if (typeof document === "undefined") return null;
  const swallow = (e) => { e.stopPropagation(); };
  return createPortal(
    <>
      <div data-testid="anchored-menu-backdrop" aria-hidden="true"
        onClick={(e) => { swallow(e); onClose(); }}
        onWheel={onClose} onTouchMove={onClose}
        style={{ position: "fixed", inset: 0, zIndex: ANCHORED_MENU_Z - 1, background: scrim ? T.scrim : "transparent" }} />
      {/* Caixa de referência = a área segura: as medidas do menu saem dela e nunca passam do entalhe. */}
      <div ref={boxRef}
        style={{ position: "fixed", top: SAFE_TOP, left: SAFE_LEFT, right: SAFE_RIGHT, bottom: SAFE_BOTTOM, zIndex: ANCHORED_MENU_Z, pointerEvents: "none" }}>
        <div ref={menuRef} role="menu" {...rest}
          onKeyDown={onMenuKeyDown}
          onFocus={() => { focusInsideRef.current = true; }}
          onBlur={(e) => { if (!menuRef.current?.contains(e.relatedTarget)) focusInsideRef.current = false; }}
          style={{ position: "absolute", pointerEvents: "auto", width, boxSizing: "border-box", overflowY: "auto", overflowX: "hidden", overscrollBehavior: "contain",
            background: T.surface, border: `1px solid ${T.border}`, ...style,
            ...(pos ? { left: pos.left, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight, maxWidth: pos.maxWidth } : { left: 0, top: 0, visibility: "hidden" }) }}>
          {children}
        </div>
      </div>
    </>,
    document.body,
  );
}
