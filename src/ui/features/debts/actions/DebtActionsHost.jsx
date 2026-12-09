import React, { useEffect, useRef } from "react";

import { UndoToast } from "../../transactions/UndoToast.jsx";
import { completeDebtTerms, confirmPrepaymentApplication, dismissInstallmentConfirmation, reverseDebtMovement, unarchiveDebt } from "../../../../api/debts";
import { useUndoNotice } from "../../cards/model/hooks/useUndoNotice.js";
import { fmtPercent, ordinal } from "../model/debtFormat.js";
import { MarkPaidDialog } from "./MarkPaidDialog.jsx";
import { PrepaymentDialog } from "./PrepaymentDialog.jsx";
import { SettleDialog } from "./SettleDialog.jsx";
import { ArchiveDialog, DeleteDialog, EditDebtDialog, ObservedBalanceDialog, PayoffQuoteDialog, UndoSettlementDialog } from "./SimpleDialogs.jsx";
import { useDebtWriter } from "./actionsCommon.jsx";

const IMMEDIATE = new Set(["confirmApplication", "notPaid", "unarchive", "acceptRate", "undoPrepayment"]);

/** Escritas de um toque (sem janela): escolha do banco, “Não paguei”, desarquivar, “Usar essa taxa”, desfazer extra. */
function useImmediate({ action, debt, organizationId, notices, onReload, onClose }) {
  const writer = useDebtWriter({ organizationId, debt, notices, onReload });
  const done = useRef(null);
  useEffect(() => {
    if (!action || !IMMEDIATE.has(action.kind) || done.current === action) return;
    done.current = action;
    const o = organizationId;
    const id = debt.id;
    const spec = {
      confirmApplication: () => ({ task: () => confirmPrepaymentApplication(o, id, action.application.movement_id, action.choice), notice: "Escolha registrada." }),
      notPaid: () => ({ task: () => dismissInstallmentConfirmation(o, id, action.installment.seq), notice: `${ordinal(action.installment.number)} parcela marcada como não paga.` }),
      unarchive: () => ({ task: () => unarchiveDebt(o, id), notice: `${debt.name} voltou para a lista.` }),
      acceptRate: () => ({ task: () => completeDebtTerms(o, id, { source: "implied_rate", offer_rate: debt.implied_rate_offer.rate }), notice: `Usando a taxa estimada de ${fmtPercent(debt.implied_rate_offer?.rate?.value, 2)}% ao mês.` }),
      undoPrepayment: () => ({ task: () => reverseDebtMovement(o, id, action.movementId), notice: "Pagamento extra desfeito." }),
    }[action.kind]();
    writer.run(spec).then((r) => {
      if (!r.ok) notices.notify({ id: `fail:${Date.now()}`, text: r.message?.text ?? "Não foi possível salvar. Tente de novo.", undo: null });
      onClose();
    });
  }, [action]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * Janelas (computador) e folhas (celular) de B6 + escritas de um toque + o aviso com Desfazer (A4, R-G13). `action` =
 * `{ kind, … }` ou `null`. Depois de gravar, recarrega detalhe, cronograma e histórico (`onReload`) e esquece a memória da org.
 */
export function DebtActionsHost({ action, debt, schedule, organizationId, isMobile, today, onClose, onReload, onNavigate, onOpenAction }) {
  const notices = useUndoNotice();
  useImmediate({ action, debt, organizationId, notices, onReload, onClose });
  const common = { debt, organizationId, isMobile, today, notices, onReload, onClose, onNavigate, onOpenAction, schedule };
  const kind = action?.kind;
  return (
    <>
      {kind === "markPaid" ? <MarkPaidDialog {...common} installment={action.installment} /> : null}
      {kind === "prepayment" ? <PrepaymentDialog {...common} initial={action.initial ?? null} /> : null}
      {kind === "settle" ? <SettleDialog {...common} /> : null}
      {kind === "undoSettlement" ? <UndoSettlementDialog {...common} /> : null}
      {kind === "archive" ? <ArchiveDialog {...common} /> : null}
      {kind === "delete" ? <DeleteDialog {...common} /> : null}
      {kind === "observedBalance" ? <ObservedBalanceDialog {...common} /> : null}
      {kind === "payoffQuote" ? <PayoffQuoteDialog {...common} /> : null}
      {kind === "edit" ? <EditDebtDialog {...common} /> : null}
      <div data-spec={notices.notice?.spec}>
        <UndoToast toast={notices.notice ? { id: notices.notice.id, label: notices.notice.text } : null} onUndo={notices.notice?.undo ? () => notices.undo() : undefined} ttlMs={null} variant="cards" isMobile={isMobile} />
      </div>
    </>
  );
}
