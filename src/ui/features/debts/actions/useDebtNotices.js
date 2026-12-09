import { useMemo, useRef } from "react";
import { useRouter } from "@tanstack/react-router";

import { clearDebtNotice, showDebtNotice } from "../shared/debtNotice.jsx";
import { afterWrite } from "../../cards/model/hooks/useUndoNotice.js";

/** Põe o id `data-spec` da linha da SPEC (A13, A40…) no aviso, que vive numa raiz própria no `body`. */
function tagNotice(spec) {
  if (!spec || typeof document === "undefined") return;
  const host = document.querySelector("[data-debt-notice-host]");
  if (!host) return;
  const apply = () => { const el = host.firstElementChild; if (el) el.setAttribute("data-spec", spec); return Boolean(el); };
  if (apply()) return;
  const observer = new MutationObserver(() => { if (apply()) observer.disconnect(); });
  observer.observe(host, { childList: true, subtree: true });
  setTimeout(() => observer.disconnect(), 3000);
}

/**
 * Avisos com “Desfazer” das escritas de Dívidas (R-G13). Usa o aviso que sobrevive à troca de rota (`showDebtNotice`): Quitar,
 * Arquivar e Excluir saem do detalhe e o Desfazer continua na Lista. O `undo` entra CRU, como veio do BE; a chave de
 * idempotência é criada uma vez e reusada em cada toque. Uma nova escrita ou a próxima troca de rota tira o aviso.
 * `notify({ id, text, undo, spec, arrive })`: `arrive` = caminho para onde a escrita leva (padrão: o caminho atual).
 */
export function useDebtNotices({ organizationId, isMobile = false, onReload = null }) {
  const router = useRouter({ warn: false });
  const latest = useRef({});
  latest.current = { organizationId, isMobile, onReload, router };
  return useMemo(() => ({
    notify: ({ id, text, undo = null, spec = null, arrive = null }) => {
      const cur = latest.current;
      showDebtNotice({
        id, text, undo, isMobile: cur.isMobile, organizationId: cur.organizationId, router: cur.router,
        arrivePath: arrive ?? cur.router?.state?.location?.pathname ?? null,
        onUndone: () => afterWrite(cur.organizationId, [cur.onReload]),
      });
      tagNotice(spec);
    },
    leave: () => clearDebtNotice(),
  }), []);
}
