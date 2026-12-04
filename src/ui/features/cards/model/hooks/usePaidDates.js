import { useMemo } from "react";
import { getCreditCardInvoice } from "../../../../../api/creditCards";
import { invoiceKey } from "../moveInstallment.js";
import { requestKey, useKeyedResource } from "./requestKey.js";

/**
 * A data de pagamento das faturas PAGAS. O histórico (`invoices/history`) não traz `paid_date`; só a fatura avulsa
 * (`invoices/{ano}/{mês}`) traz. Para cada fatura paga do histórico que ainda não tem a data, lê a fatura avulsa (em paralelo).
 * Quem falhar fica SEM data (o texto some com o "desde"/"em"; nunca "—" nem data inventada). Devolve `invoices` com `paidDate` preenchido
 * onde se soube (a do histórico, se houver, vale). `only` = chaves "AAAA-MM" que importam (só essas são lidas; `null` = todas as pagas). `enabled=false` não faz pedido.
 */
export function usePaidDates({ organizationId, card, invoices, only = null, enabled = true }) {
  const onlyKey = only == null ? null : [...only].sort().join(",");
  const missing = useMemo(() => (invoices ?? []).filter((i) => i.status === "paid" && !i.paidDate && i.year != null && i.month != null && (onlyKey == null || onlyKey.split(",").includes(invoiceKey(i)))).map((i) => ({ year: i.year, month: i.month })), [invoices]);
  const on = enabled && Boolean(organizationId) && card?.id != null && missing.length > 0;
  const resource = useKeyedResource({
    key: on ? requestKey("paid-dates", organizationId, card.id, missing.map(invoiceKey).join(",")) : null,
    load: async () => {
      const settled = await Promise.allSettled(missing.map((m) => getCreditCardInvoice(card.id, m.year, m.month, organizationId, { emptyAsNull: true })));
      const dates = {};
      settled.forEach((result, index) => { const date = result.status === "fulfilled" ? result.value?.paid_date : null; if (date) dates[invoiceKey(missing[index])] = date; });
      return dates;
    },
  });
  const dates = resource.status === "ready" ? resource.data : null;
  const dated = useMemo(() => (dates ? (invoices ?? []).map((i) => (i.status === "paid" && !i.paidDate && dates[invoiceKey(i)] ? { ...i, paidDate: dates[invoiceKey(i)] } : i)) : invoices), [invoices, dates]);
  return { invoices: dated };
}
