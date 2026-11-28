import { useCallback, useEffect, useState } from "react";
import { listCreditCards, getCurrentCreditCardInvoice } from "../../../api/creditCards";
import { getOverviewAlerts, pickBudgetNearLimit } from "../../../api/overviewAlerts";
import { getTransactionsSummary } from "../../../api/transactions";

const EMPTY = { budgetAlert: null, incomeToday: null, dueInvoice: null };

/**
 * Os sinais "de hoje" que escolhem a frase do topo da Visão Geral. São independentes
 * do período do seletor (a frase fala de HOJE) e cada um falha sozinho: a falta de um
 * só tira a sua linha da tabela, nunca derruba a tela nem vira zero.
 *
 *  - `budgetAlert`: aviso "orçamento ≥ 80%" (`GET /v1/overview/alerts`);
 *  - `incomeToday`: receita que entrou hoje (resumo de transações do dia), `null` se não leu;
 *  - `dueInvoice`: fatura atual de algum cartão que vence hoje e ainda não foi paga.
 *
 * `today` é a data LOCAL ("YYYY-MM-DD"); `refreshKey` sobe a cada transação salva.
 */
export function useOverviewSignals({ organizationId, enabled = true, today, refreshKey = 0 }) {
  const [state, setState] = useState(EMPTY);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!enabled || !organizationId || !today) {
      setState(EMPTY);
      return undefined;
    }
    let cancelled = false;

    const readAlerts = () =>
      getOverviewAlerts(organizationId, today).then(pickBudgetNearLimit);

    const readIncomeToday = () =>
      getTransactionsSummary({ organization_id: organizationId, date_start: today, date_end: today }).then(
        (s) => (typeof s?.total_income === "number" ? s.total_income : null),
      );

    const readDueInvoice = async () => {
      const cards = await listCreditCards(organizationId);
      const invoices = await Promise.all(
        (cards || []).map((card) =>
          getCurrentCreditCardInvoice(card.id, organizationId, { emptyAsNull: true })
            .then((invoice) => ({ card, invoice }))
            .catch(() => ({ card, invoice: null })),
        ),
      );
      const due = invoices.find(
        ({ invoice }) => invoice && invoice.due_date === today && invoice.status !== "paid",
      );
      if (!due) return null;
      const { card, invoice } = due;
      const [year, month] = String(invoice.month).split("-").map(Number);
      return {
        cardId: card.id,
        cardName: card.description || [card.brand, card.last4 ? `••${card.last4}` : ""].filter(Boolean).join(" "),
        amount: invoice.total_amount,
        currency: card.currency ?? null,
        status: invoice.status,
        year,
        month,
      };
    };

    Promise.allSettled([readAlerts(), readIncomeToday(), readDueInvoice()]).then(
      ([alerts, income, invoice]) => {
        if (cancelled) return;
        setState({
          budgetAlert: alerts.status === "fulfilled" ? alerts.value : null,
          incomeToday: income.status === "fulfilled" ? income.value : null,
          dueInvoice: invoice.status === "fulfilled" ? invoice.value : null,
        });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [enabled, organizationId, today, refreshKey, version]);

  return { ...state, reload };
}
