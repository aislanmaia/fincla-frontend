import { useCallback, useState } from "react";
import { markInvoicePaid } from "../../../api/creditCards";

/**
 * Executa a ação da frase do estado (a que fica ao lado da frase no computador e dentro do
 * card no celular). Só a fatura mexe no servidor; as demais navegam ou abrem o lançamento.
 */
export function useOverviewAction(vm) {
  const { organizationId, onNav, onNewTx, signals, refetch, reloadAccounts, appliedRange, todayYmd } = vm;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const run = useCallback(
    async (action) => {
      if (!action || pending) return;
      setError("");
      switch (action.kind) {
        case "register-income":
          onNewTx?.({ tipo: "receita" });
          return;
        case "view-invoice":
          onNav("cards");
          return;
        case "view-category":
          // Orçamento é mensal: o mês de hoje, do dia 1 até hoje.
          onNav("transactions", {
            filterCat: action.categoryName,
            txFrom: `${todayYmd.slice(0, 8)}01`,
            txTo: todayYmd,
          });
          return;
        case "see-where-it-went":
          onNav("transactions", { txFrom: appliedRange.start, txTo: appliedRange.end });
          return;
        case "see-income":
          onNav("transactions", { txFrom: todayYmd, txTo: todayYmd });
          return;
        case "mark-invoice-paid": {
          const due = signals.dueInvoice;
          if (!due) return;
          setPending(true);
          try {
            await markInvoicePaid(due.cardId, due.year, due.month, organizationId);
            signals.reload();
            refetch();
            // Pagar a fatura mexe no saldo das contas: sem isto o card seguiria com o número de antes.
            reloadAccounts?.();
          } catch {
            setError("Não foi possível marcar a fatura como paga. Tente de novo.");
          } finally {
            setPending(false);
          }
          return;
        }
        default:
      }
    },
    [pending, onNav, onNewTx, signals, refetch, reloadAccounts, reloadAccounts, appliedRange, todayYmd, organizationId],
  );

  return { run, pending, error };
}
