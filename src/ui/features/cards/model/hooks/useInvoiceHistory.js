import { useMemo } from "react";
import { getInvoiceHistory } from "../../../../../api/creditCards";
import { toCents, localToday } from "../format.js";
import { toInvoice } from "../invoiceStatus.js";
import { invoiceDates } from "../cardLabels.js";
import { requestKey, useKeyedResource } from "./requestKey.js";

const withCycleDates = (row, card) => {
  if (row.closing_date && row.due_date) return row;
  const { closingDate, dueDate } = invoiceDates(card, { year: row.year, month: row.month });
  return { ...row, closing_date: row.closing_date ?? closingDate, due_date: row.due_date ?? dueDate };
};

/**
 * Faturas passadas do cartão (`invoices/history`, `months` ≤ 24). Cada linha vem normalizada (`toInvoice`) e leva os campos
 * extras que as telas leem: `invoiceId` (mês sem fatura = `null`: não vira linha nem R$ 0,00), `recurringChargesCents` (BE-5:
 * `null` = não sei, nunca 0), `reconciled` e `paidAccountId` (BE-7: opcionais, `undefined` até o backend trazer).
 * Só as faturas que existem entram em `invoices`; `rows` guarda a resposta crua na ordem do servidor.
 */
export function useInvoiceHistory({ organizationId, card, months = 6, includeCategorySeries = false, includeCommitments = false, today = localToday(), enabled = true }) {
  const cardId = card?.id ?? null;
  const safeMonths = Math.min(Math.max(1, months), 24);
  const resource = useKeyedResource({
    key: organizationId && cardId != null && enabled ? requestKey("history", organizationId, cardId, safeMonths, includeCategorySeries, includeCommitments) : null,
    load: () => getInvoiceHistory(cardId, organizationId, safeMonths, includeCategorySeries, includeCommitments),
  });
  const view = useMemo(() => {
    if (resource.status !== "ready") return null;
    const rows = resource.data?.monthly_data ?? [];
    return {
      rows,
      invoices: rows
        .filter((r) => r.invoice_id != null)
        .map((r) => ({
          // O backend grava "open" até pagar: o fechamento sai do ciclo do cartão (entre fechamento e vencimento = fechada).
          ...toInvoice(withCycleDates(r, card), card?.currency ?? null, { today }),
          invoiceId: r.invoice_id,
          recurringChargesCents: toCents(r.recurring_charges_amount),
          reconciled: r.reconciled,
          paidAccountId: r.paid_account_id,
          lastReconciliation: r.last_reconciliation,
        })),
      isEmpty: rows.filter((r) => r.invoice_id != null).length === 0,
    };
  }, [resource.status, resource.data, card?.currency, card?.closing_day, card?.due_day, card?.cycle_rules, today]);
  return { ...resource, ...(view ?? { rows: [], invoices: [], isEmpty: false }) };
}
