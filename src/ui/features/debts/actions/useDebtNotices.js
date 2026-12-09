import { useMemo, useRef } from "react";
import { useRouter } from "@tanstack/react-router";

import { clearDebtNotice, showDebtNotice } from "../shared/debtNotice.jsx";

/**
 * Avisos com “Desfazer” das escritas de Dívidas (R-G13). Usa o aviso que sobrevive à troca de rota (`showDebtNotice`): Quitar,
 * Arquivar e Excluir saem do detalhe e o Desfazer continua na Lista. O `undo` entra CRU, como veio do BE; a chave de
 * idempotência é criada uma vez e reusada em cada toque. Uma nova escrita ou a próxima troca de rota tira o aviso.
 * `notify({ id, text, undo, spec, arrive })`: `arrive` = caminho para onde a escrita leva (padrão: o caminho atual).
 */
export function useDebtNotices({ organizationId, isMobile = false }) {
  const router = useRouter({ warn: false });
  const latest = useRef({});
  latest.current = { organizationId, isMobile, router };
  return useMemo(() => ({
    notify: ({ id, text, undo = null, spec = null, arrive = null, debtId = null }) => {
      const cur = latest.current;
      showDebtNotice({
        id, text, undo, isMobile: cur.isMobile, organizationId: cur.organizationId, router: cur.router,
        arrivePath: arrive ?? cur.router?.state?.location?.pathname ?? null, debtId, dataSpec: spec ?? undefined,
      });
    },
    leave: () => clearDebtNotice(),
  }), []);
}
