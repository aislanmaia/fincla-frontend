import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getOverviewAlerts, pickBudgetNearLimit } from "../../../api/overviewAlerts";
import { getTransactionsSummary } from "../../../api/transactions";
import { BUDGETS_CHANGED_EVENT } from "../../../api/budgets";
import { withInvoiceAlerts, withMoneyContext } from "./overviewAlertsView.js";

const EMPTY = { budgetAlert: null, alertsResponse: null, incomeToday: null };

/**
 * Os sinais "de hoje" que escolhem a frase do topo da Visão Geral. São independentes
 * do período do seletor (a frase fala de HOJE) e cada um falha sozinho: a falta de um
 * só tira a sua linha da tabela, nunca derruba a tela nem vira zero.
 *
 *  - `budgetAlert`: aviso "orçamento ≥ 80%" (`GET /v1/overview/alerts`);
 *  - `alertsResponse`: a resposta inteira desse endpoint (o card de avisos, #376), na ordem do servidor;
 *  - `incomeToday`: receita que entrou hoje (resumo de transações do dia), `null` se não leu;
 *
 * As FATURAS não são lidas aqui: vêm de `useInvoicesOverview` (fonte única) via `invoiceEntries`, que entram
 * na lista de avisos; a frase do topo lê a fatura que vence hoje das mesmas entradas.
 *
 * `today` é a data LOCAL ("YYYY-MM-DD"); `refreshKey` sobe a cada transação salva.
 */
export function useOverviewSignals({ organizationId, enabled = true, today, refreshKey = 0, invoiceEntries = null }) {
  const [state, setState] = useState(EMPTY);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  // Organização + dia da última leitura: outra chave = outros dados, e os da anterior não podem
  // aparecer enquanto a nova carrega. Mesma chave (transação salva, fatura paga) = recarga:
  // o que está na tela fica até chegar o novo.
  const keyRef = useRef(null);

  useEffect(() => {
    if (!enabled || !organizationId || !today) {
      keyRef.current = null;
      setState(EMPTY);
      return undefined;
    }
    const key = `${organizationId}|${today}`;
    if (keyRef.current !== key) {
      keyRef.current = key;
      setState(EMPTY);
    }
    let cancelled = false;

    const readAlerts = () => getOverviewAlerts(organizationId, today);

    const readIncomeToday = () =>
      getTransactionsSummary({ organization_id: organizationId, date_start: today, date_end: today }).then(
        (s) => (typeof s?.total_income === "number" ? s.total_income : null),
      );

    Promise.allSettled([readAlerts(), readIncomeToday()]).then(
      ([alertsRes, incomeRes]) => {
        if (cancelled) return;
        setState({
          budgetAlert: alertsRes.status === "fulfilled" ? pickBudgetNearLimit(alertsRes.value) : null,
          alertsResponse: alertsRes.status === "fulfilled" ? alertsRes.value : null,
          incomeToday: incomeRes.status === "fulfilled" ? incomeRes.value : null,
        });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [enabled, organizationId, today, refreshKey, version]);

  // Um limite mudou (ex.: "Ajustar orçamento" no aviso): os avisos de hoje são relidos.
  useEffect(() => {
    window.addEventListener(BUDGETS_CHANGED_EVENT, reload);
    return () => window.removeEventListener(BUDGETS_CHANGED_EVENT, reload);
  }, [reload]);

  // "Fatura do X vence em N dias" (#374): montado aqui a partir das faturas do card, na mesma lista.
  const alertsResponse = useMemo(
    () => withInvoiceAlerts(withMoneyContext(state.alertsResponse), invoiceEntries, today),
    [state.alertsResponse, invoiceEntries, today],
  );
  return { ...state, alertsResponse, reload };
}
