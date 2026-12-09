import React from "react";
import { createRoot } from "react-dom/client";

import { SAVE_FAILED_NOTICE } from "../../cards/model/hooks/useUndoNotice.js";
import { UndoToast } from "../../transactions/UndoToast.jsx";

/**
 * O aviso com Desfazer que sobrevive à troca de tela (CR10, CC11): depois de cadastrar, a pessoa vai para o detalhe
 * da dívida nova e o aviso continua lá, sem cronômetro (R-G13). Vive numa raiz própria no `body`, então não depende
 * de a página nova saber dele. Um só aviso por vez; sai ao clicar em “Desfazer”, quando outro entra ou quando a rota
 * muda para fora de `arrivePath` (próxima ação).
 */
let host = null;
let root = null;
let stopRouter = null;

function render(toast, onUndo, isMobile) {
  if (!host) {
    host = document.createElement("div");
    host.setAttribute("data-debt-notice-host", "");
    document.body.appendChild(host);
    root = createRoot(host);
  }
  root.render(<UndoToast toast={toast} onUndo={onUndo} ttlMs={null} variant="cards" isMobile={isMobile} />);
}

/** Tira o aviso da tela. */
export function clearDebtNotice() {
  stopRouter?.();
  stopRouter = null;
  if (!root) return;
  const r = root;
  const h = host;
  root = null;
  host = null;
  // Desmonta fora do ciclo de renderização que possa estar em curso.
  queueMicrotask(() => { r.unmount(); h?.remove(); });
}

/**
 * `undo`: `{ run }` (o que reenvia o `undo` do BE) ou `null`. `onUndone()` roda depois de desfeito (a tela se ajusta).
 * `router` + `arrivePath`: quando a rota resolve para outro caminho, o aviso sai.
 */
export function showDebtNotice({ id, text, undo = null, isMobile = false, onUndone = null, router = null, arrivePath = null }) {
  stopRouter?.();
  stopRouter = null;
  const toast = { id, label: text };
  const failed = () => render({ id: `${id}:undo-failed`, label: SAVE_FAILED_NOTICE }, undefined, isMobile);
  const onUndo = undo?.run
    ? async () => {
        clearDebtNotice();
        try {
          await undo.run();
          onUndone?.();
        } catch {
          failed();
        }
      }
    : undefined;
  render(toast, onUndo, isMobile);
  if (router?.subscribe && arrivePath) {
    stopRouter = router.subscribe("onResolved", () => {
      const path = router.state?.location?.pathname;
      if (path && path !== arrivePath) clearDebtNotice();
    });
  }
}
