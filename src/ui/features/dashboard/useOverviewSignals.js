import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getOverviewAlerts, pickBudgetNearLimit } from "../../../api/overviewAlerts";
import { getTransactionsSummary } from "../../../api/transactions";
import { BUDGETS_CHANGED_EVENT } from "../../../api/budgets";
import { readSignalsCache, writeSignalsCache } from "./dashboardCache.js";
import { withInvoiceAlerts, withMoneyContext } from "./overviewAlertsView.js";

const NOT_LOADED = { alerts: false, incomeToday: false };
const EMPTY = { orgId: null, budgetAlert: null, alertsResponse: null, incomeToday: null, loaded: NOT_LOADED };

/**
 * Os sinais "de hoje" que escolhem a frase do topo da Visão Geral. São independentes
 * do período do seletor (a frase fala de HOJE) e cada um falha sozinho: a falta de um
 * só tira a sua linha da tabela, nunca derruba a tela nem vira zero.
 *
 *  - `budgetAlert`: aviso "orçamento ≥ 80%" (`GET /v1/overview/alerts`);
 *  - `alertsResponse`: a resposta inteira desse endpoint (o card de avisos, #376), na ordem do servidor;
 *  - `incomeToday`: receita que entrou hoje (resumo de transações do dia), `null` se não leu;
 *  - `loaded`: `{ alerts, incomeToday }` — cada sinal chega sozinho; `false` = ainda não
 *    chegou (a tela mostra esqueleto), `true` com valor `null` = chegou e não há (ou falhou).
 *
 * As FATURAS não são lidas aqui: vêm de `useInvoicesOverview` (fonte única) via `invoiceEntries`, que entram
 * na lista de avisos; a frase do topo lê a fatura que vence hoje das mesmas entradas.
 *
 * `today` é a data LOCAL ("YYYY-MM-DD"); `refreshKey` sobe a cada transação salva.
 */
export function useOverviewSignals({ organizationId, enabled = true, today, refreshKey = 0, invoiceEntries = null }) {
  const [state, setState] = useState(() => {
    const cached = enabled && organizationId && today ? readSignalsCache(organizationId, today, refreshKey) : null;
    return cached ?? EMPTY;
  });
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
      setState(readSignalsCache(organizationId, today, refreshKey) ?? EMPTY);
    }
    let cancelled = false;

    const readAlerts = () => getOverviewAlerts(organizationId, today);

    const readIncomeToday = () =>
      getTransactionsSummary({ organization_id: organizationId, date_start: today, date_end: today }).then(
        (s) => (typeof s?.total_income === "number" ? s.total_income : null),
      );

    // Cada sinal entra na tela quando chega.
    readAlerts().then(
      (res) => !cancelled && setState((s) => ({ ...s, orgId: organizationId, budgetAlert: pickBudgetNearLimit(res), alertsResponse: res, loaded: { ...s.loaded, alerts: true } })),
      () => !cancelled && setState((s) => ({ ...s, orgId: organizationId, budgetAlert: null, alertsResponse: null, loaded: { ...s.loaded, alerts: true } })),
    );
    readIncomeToday().then(
      (v) => !cancelled && setState((s) => ({ ...s, orgId: organizationId, incomeToday: v, loaded: { ...s.loaded, incomeToday: true } })),
      () => !cancelled && setState((s) => ({ ...s, orgId: organizationId, incomeToday: null, loaded: { ...s.loaded, incomeToday: true } })),
    );
    return () => {
      cancelled = true;
    };
  }, [enabled, organizationId, today, refreshKey, version]);

  // Tudo que chegou vira o "ao voltar" desta organização e deste dia.
  useEffect(() => {
    if (organizationId && today && state.loaded.alerts && state.loaded.incomeToday) {
      writeSignalsCache(organizationId, today, state, refreshKey, state.orgId);
    }
  }, [state, organizationId, today, refreshKey]);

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
  // No quadro logo depois da troca de organização o estado ainda é o da anterior (a página não remonta):
  // a chave confere no render, não só no efeito, e o que não é desta organização nunca sai daqui.
  const own = state.orgId === organizationId;
  return own ? { ...state, alertsResponse, reload } : { ...EMPTY, alertsResponse: null, reload };
}
