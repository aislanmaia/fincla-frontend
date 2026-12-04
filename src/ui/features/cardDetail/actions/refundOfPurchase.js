import { formatYmdToBrDisplay, pickCategoryTagFromApiTransaction } from "../../../data/transactionsAdapter.js";
import { toCents } from "../../cards/model/format.js";

/**
 * "Lançar estorno" de uma compra: o que `CardActionsHost.openRefund({ card, transaction })` entrega ao `App`, no formato da Nova
 * transação. Valor = a compra inteira (parcela × nº de parcelas quando parcelada); sem valor conhecido, não inventa zero.
 * Devolve `null` sem a compra (nada a ligar).
 */
export function refundOfPurchase({ card, transaction } = {}) {
  if (transaction?.id == null) return null;
  const id = Number(transaction.id);
  const part = transaction.installment_info?.[0] ?? null;
  const total = Number(part?.total_installments) || 0;
  const eachCents = toCents(part?.amount);
  // Total da compra: o `original_total` que a API manda (como a série o guarda). Sem ele, parcela × N (não há campo confiável; fica o arredondamento).
  const originalCents = toCents(transaction.original_total);
  const cents = originalCents != null ? Math.abs(originalCents) : total > 1 && eachCents != null ? Math.abs(eachCents) * total : (() => { const c = toCents(transaction.value); return c == null ? null : Math.abs(c); })();
  const amount = cents == null ? null : cents / 100;
  const tag = pickCategoryTagFromApiTransaction(transaction);
  const category = tag?.custom_name || tag?.label || tag?.name || undefined;
  const cardId = card?.public_id ?? card?.id ?? null;
  const numericCardId = card?.id != null && Number.isFinite(Number(card.id)) ? Number(card.id) : null;
  return {
    id,
    preConfig: {
      tipo: "despesa",
      isEstorno: true,
      method: "credito",
      ...(cardId != null ? { cartaoId: String(cardId) } : {}),
      ...(category ? { cat: category } : {}),
      categoryTagId: null,
      refundOfTransactionId: id,
      refundLinkedTx: {
        id,
        desc: transaction.description,
        // A data da COMPRA: a da primeira parcela da compra parcelada (`purchase_date`); à vista (ou sem ela), a da transação.
        dateLabel: formatYmdToBrDisplay(String(part?.purchase_date ?? transaction.date ?? "").slice(0, 10)) || undefined,
        val: amount,
        cat: category,
        categoryTagId: null,
        paymentMethodKey: "credito",
        cardId: numericCardId,
      },
      ...(amount != null ? { valorInicial: amount } : {}),
    },
  };
}
