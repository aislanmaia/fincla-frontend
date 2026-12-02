import { useCallback } from "react";
import { markInvoicePaid, unmarkInvoicePaid } from "../../../../../api/creditCards";
import { cardShortName } from "../cardLabels.js";
import { paidNoticeText } from "../undo.js";
import { afterWrite, errorCode, useAction } from "./useUndoNotice.js";

export const MARK_PAID_FAILED = "Não foi possível marcar a fatura como paga. Tente novamente.";
export const ALREADY_PAID = "Esta fatura já está marcada como paga.";
export const UNMARK_FAILED = "Não foi possível desfazer o pagamento. Tente novamente.";
export const NOT_PAID = "Esta fatura não está marcada como paga.";

const markPaidMessage = (error) => (errorCode(error) === "INVOICE_ALREADY_PAID" ? ALREADY_PAID : MARK_PAID_FAILED);
const unmarkMessage = (error) => (errorCode(error) === "INVOICE_NOT_PAID" ? NOT_PAID : UNMARK_FAILED);

/**
 * Marcar como paga (com data e conta, BE-8) e desfazer pagamento. Sucesso: aviso "Fatura de {mês} do {cartão} marcada como
 * paga" com Desfazer (= `unmark-paid`, que limpa a conta que pagou), memória da organização esquecida e SÓ os blocos em
 * `reload` recarregados (fatura, histórico, "A pagar até"…). Erro: a mensagem da §6, sem recarregar nem avisar.
 * `notices` = o objeto de `useUndoNotice`.
 */
export function useInvoicePayment({ organizationId, card, notices, reload = [] }) {
  const action = useAction();

  const unmarkPaid = useCallback(async ({ year, month }) => {
    notices.leave("mutation-started");
    const result = await action.run(() => unmarkInvoicePaid(card.id, year, month, organizationId), unmarkMessage);
    if (result.ok) afterWrite(organizationId, reload);
    return result;
  }, [action.run, card?.id, organizationId, notices, reload]);

  const markPaid = useCallback(async ({ year, month, paidDate, accountId }) => {
    notices.leave("mutation-started");
    const result = await action.run(() => markInvoicePaid(card.id, year, month, organizationId, paidDate, accountId), markPaidMessage);
    if (!result.ok) return result;
    afterWrite(organizationId, reload);
    notices.notify({
      id: `paid:${card.id}:${year}-${month}`,
      text: paidNoticeText({ month, cardName: cardShortName(card) }),
      undo: { run: async () => { await unmarkInvoicePaid(card.id, year, month, organizationId); afterWrite(organizationId, reload); } },
    });
    return result;
  }, [action.run, card, organizationId, notices, reload]);

  return { markPaid, unmarkPaid, pending: action.pending, error: action.error };
}
