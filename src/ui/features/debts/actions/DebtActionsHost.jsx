import React, { useEffect, useRef } from "react";

import { completeDebtTerms, confirmPrepaymentApplication, dismissInstallmentConfirmation, reverseDebtMovement, unarchiveDebt } from "../../../../api/debts";
import { useDebtNotices } from "./useDebtNotices.js";
import { fmtPercent, ordinal } from "../model/debtFormat.js";
import { MarkPaidDialog } from "./MarkPaidDialog.jsx";
import { OverdraftPaymentDialog } from "./OverdraftPaymentDialog.jsx";
import { isOverdraft } from "../model/revolvingModel.js";
import { PrepaymentDialog } from "./PrepaymentDialog.jsx";
import { SettleDialog } from "./SettleDialog.jsx";
import { ArchiveDialog, DeleteDialog, EditDebtDialog, ObservedBalanceDialog, PayoffQuoteDialog, SetRateDialog, UndoSettlementDialog } from "./SimpleDialogs.jsx";
import { useDebtWriter } from "./actionsCommon.jsx";

const IMMEDIATE = new Set(["confirmApplication", "notPaid", "unarchive", "acceptRate", "undoPrepayment"]);

/** Escritas de um toque (sem janela): escolha do banco, “Não paguei”, desarquivar, “Usar essa taxa”, desfazer extra. */
function useImmediate({ action, debt, organizationId, notices, onClose }) {
  const writer = useDebtWriter({ organizationId, debt, notices });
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
      acceptRate: () => ({ task: () => completeDebtTerms(o, id, { source: "implied_rate", offer_rate: debt.implied_rate_offer?.rate?.value }), notice: `Usando a taxa estimada de ${fmtPercent(debt.implied_rate_offer?.rate?.value, 2)}% ao mês.` }),
      undoPrepayment: () => ({ task: () => reverseDebtMovement(o, id, action.movementId), notice: isOverdraft(debt) ? "Pagamento desfeito." : "Pagamento extra desfeito." }),
    }[action.kind]();
    writer.run(spec).then((r) => {
      if (!r.ok) {
        // E21 recusa o extra que nasceu dentro de “Marcar paga” (P18): ele se desfaz junto com a parcela (E17), não sozinho.
        const detail = r.error?.response?.data?.detail;
        const withInstallment = detail?.error === "DEBT_MOVEMENT_NOT_REVERSIBLE" && detail?.params?.reason === "part_of_installment_payment";
        const text = withInstallment ? "Este pagamento extra foi registrado junto com uma parcela. Para desfazer, desfaça o pagamento da parcela." : r.message?.text ?? "Não foi possível salvar. Tente de novo.";
        notices.notify({ id: `fail:${Date.now()}`, text, undo: null });
      }
      onClose();
    });
  }, [action]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * Janelas (computador) e folhas (celular) de B6 + escritas de um toque + o aviso com Desfazer (A4, R-G13). `action` =
 * `{ kind, … }` ou `null`. Depois de gravar, recarrega detalhe, cronograma e histórico (`onReload`) e esquece a memória da org.
 */
export function DebtActionsHost({ action, debt, schedule, organizationId, isMobile, today, onClose, onNavigate, onOpenAction }) {
  const notices = useDebtNotices({ organizationId, isMobile });
  useImmediate({ action, debt, organizationId, notices, onClose });
  const common = { debt, organizationId, isMobile, today, notices, onClose, onNavigate, onOpenAction, schedule };
  const kind = action?.kind;
  return (
    <>
      {kind === "markPaid" ? <MarkPaidDialog {...common} installment={action.installment} /> : null}
      {kind === "prepayment" ? (isOverdraft(debt) ? <OverdraftPaymentDialog {...common} /> : <PrepaymentDialog {...common} initial={action.initial ?? null} />) : null}
      {kind === "settle" ? <SettleDialog {...common} /> : null}
      {kind === "undoSettlement" ? <UndoSettlementDialog {...common} /> : null}
      {kind === "archive" ? <ArchiveDialog {...common} /> : null}
      {kind === "delete" ? <DeleteDialog {...common} /> : null}
      {kind === "observedBalance" ? <ObservedBalanceDialog {...common} /> : null}
      {kind === "payoffQuote" ? <PayoffQuoteDialog {...common} /> : null}
      {kind === "setRate" ? <SetRateDialog {...common} /> : null}
      {kind === "edit" ? <EditDebtDialog {...common} /> : null}
    </>
  );
}
