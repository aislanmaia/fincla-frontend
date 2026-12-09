import React from "react";
import { createRoot } from "react-dom/client";

import { newUndoKey, replayUndo } from "../../../../api/debts";
import { notifyDebtChanged } from "../model/hooks/debtInvalidation.js";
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

function render(toast, onUndo, isMobile, dataSpec) {
  if (!host) {
    host = document.createElement("div");
    host.setAttribute("data-debt-notice-host", "");
    document.body.appendChild(host);
    root = createRoot(host);
  }
  root.render(<UndoToast toast={toast} onUndo={onUndo} ttlMs={null} variant="cards" isMobile={isMobile} dataSpec={dataSpec} />);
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
 * `undo`: `{ run }` (o que reenvia o `undo` do BE) ou `null`. Também aceita o `undo` cru do BE (`{ method, path, body }`)
 * com `organizationId`: o aviso cria UMA chave de idempotência (`newUndoKey`) quando nasce e a reusa em todo toque em
 * "Desfazer" (toque duplo ou nova tentativa), então o efeito não se repete (R-G13). `onUndone()` roda depois de desfeito.
 * `dataSpec` vira `data-spec` na caixa do aviso (rastreio de SPEC). `organizationId` (+ `debtId`) faz o Desfazer bem-sucedido
 * chamar `notifyDebtChanged`, que atualiza as leituras montadas da organização.
 * `router` + `arrivePath`: quando a rota resolve para outro caminho, o aviso sai.
 */
export function showDebtNotice({ id, text, undo = null, isMobile = false, onUndone = null, router = null, arrivePath = null, organizationId = null, debtId = null, dataSpec = undefined }) {
  stopRouter?.();
  stopRouter = null;
  const toast = { id, label: text };
  const failed = () => render({ id: `${id}:undo-failed`, label: SAVE_FAILED_NOTICE }, undefined, isMobile, dataSpec);
  const undoKey = undo && !undo.run && undo.path ? newUndoKey() : null;
  const run = undo?.run
    ? () => undo.run()
    : undoKey ? () => replayUndo(organizationId, undo, { idempotencyKey: undoKey }) : null;
  const onUndo = run
    ? async () => {
        clearDebtNotice();
        try {
          await run();
          if (organizationId) notifyDebtChanged(organizationId, debtId);
          onUndone?.();
        } catch {
          failed();
        }
      }
    : undefined;
  render(toast, onUndo, isMobile, dataSpec);
  if (router?.subscribe && arrivePath) {
    stopRouter = router.subscribe("onResolved", () => {
      const path = router.state?.location?.pathname;
      if (path && path !== arrivePath) clearDebtNotice();
    });
  }
}
