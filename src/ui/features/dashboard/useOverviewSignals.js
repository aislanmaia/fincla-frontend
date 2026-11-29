import { useCallback, useEffect, useRef, useState } from "react";
import { listCreditCards, getCurrentCreditCardInvoice, getCreditCardInvoice } from "../../../api/creditCards";
import { getOverviewAlerts, pickBudgetNearLimit } from "../../../api/overviewAlerts";
import { getTransactionsSummary } from "../../../api/transactions";
import { BUDGETS_CHANGED_EVENT } from "../../../api/budgets";
import { readSignalsCache, writeSignalsCache } from "./dashboardCache.js";

const NOT_LOADED = { alerts: false, incomeToday: false, dueInvoice: false };
const EMPTY = { orgId: null, budgetAlert: null, alertsResponse: null, incomeToday: null, dueInvoice: null, loaded: NOT_LOADED };

/**
 * Os sinais "de hoje" que escolhem a frase do topo da Visão Geral. São independentes
 * do período do seletor (a frase fala de HOJE) e cada um falha sozinho: a falta de um
 * só tira a sua linha da tabela, nunca derruba a tela nem vira zero.
 *
 *  - `budgetAlert`: aviso "orçamento ≥ 80%" (`GET /v1/overview/alerts`);
 *  - `alertsResponse`: a resposta inteira desse endpoint (o card de avisos, #376), na ordem do servidor;
 *  - `incomeToday`: receita que entrou hoje (resumo de transações do dia), `null` se não leu;
 *  - `dueInvoice`: fatura atual de algum cartão que vence hoje e ainda não foi paga.
 *  - `loaded`: `{ alerts, incomeToday, dueInvoice }` — cada sinal chega sozinho; `false` = ainda não
 *    chegou (a tela mostra esqueleto), `true` com valor `null` = chegou e não há (ou falhou).
 *
 * `today` é a data LOCAL ("YYYY-MM-DD"); `refreshKey` sobe a cada transação salva.
 */
export function useOverviewSignals({ organizationId, enabled = true, today, refreshKey = 0 }) {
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

    const readDueInvoice = async () => {
      const cards = await listCreditCards(organizationId);
      // A fatura "atual" é a ABERTA; a que vence hoje costuma ser a FECHADA (mês do fechamento
      // = o de hoje ou o anterior). Lê as três e procura qualquer não paga que vence hoje.
      const [ty, tm] = today.split("-").map(Number);
      const prev = tm === 1 ? { y: ty - 1, m: 12 } : { y: ty, m: tm - 1 };
      const safe = (promise, c) => promise.then((inv) => ({ card: c, invoice: inv })).catch(() => ({ card: c, invoice: null }));
      const invoices = (
        await Promise.all(
          (cards || []).flatMap((c) => [
            safe(getCurrentCreditCardInvoice(c.id, organizationId, { emptyAsNull: true }), c),
            safe(getCreditCardInvoice(c.id, ty, tm, organizationId, { emptyAsNull: true }), c),
            safe(getCreditCardInvoice(c.id, prev.y, prev.m, organizationId, { emptyAsNull: true }), c),
          ]),
        )
      );
      const due = invoices.find(
        (row) => row.invoice && row.invoice.due_date === today && row.invoice.status !== "paid",
      );
      if (!due) return null;
      const { card, invoice } = due;
      const [invYear, invMonth] = String(invoice.month).split("-").map(Number);
      return {
        cardId: card.id,
        cardName: card.description || [card.brand, card.last4 ? `••${card.last4}` : ""].filter(Boolean).join(" "),
        amount: invoice.total_amount,
        currency: card.currency ?? null,
        status: invoice.status,
        year: invYear,
        month: invMonth,
      };
    };

    // Cada sinal entra na tela quando chega: a fatura (3 leituras por cartão) não segura os avisos.
    readAlerts().then(
      (res) => !cancelled && setState((s) => ({ ...s, orgId: organizationId, budgetAlert: pickBudgetNearLimit(res), alertsResponse: res, loaded: { ...s.loaded, alerts: true } })),
      () => !cancelled && setState((s) => ({ ...s, orgId: organizationId, budgetAlert: null, alertsResponse: null, loaded: { ...s.loaded, alerts: true } })),
    );
    readIncomeToday().then(
      (v) => !cancelled && setState((s) => ({ ...s, orgId: organizationId, incomeToday: v, loaded: { ...s.loaded, incomeToday: true } })),
      () => !cancelled && setState((s) => ({ ...s, orgId: organizationId, incomeToday: null, loaded: { ...s.loaded, incomeToday: true } })),
    );
    readDueInvoice().then(
      (v) => !cancelled && setState((s) => ({ ...s, orgId: organizationId, dueInvoice: v, loaded: { ...s.loaded, dueInvoice: true } })),
      () => !cancelled && setState((s) => ({ ...s, orgId: organizationId, dueInvoice: null, loaded: { ...s.loaded, dueInvoice: true } })),
    );
    return () => {
      cancelled = true;
    };
  }, [enabled, organizationId, today, refreshKey, version]);

  // Tudo que chegou vira o "ao voltar" desta organização e deste dia.
  useEffect(() => {
    if (organizationId && today && state.loaded.alerts && state.loaded.incomeToday && state.loaded.dueInvoice) {
      writeSignalsCache(organizationId, today, state, refreshKey, state.orgId);
    }
  }, [state, organizationId, today, refreshKey]);

  // Um limite mudou (ex.: "Ajustar orçamento" no aviso): os avisos de hoje são relidos.
  useEffect(() => {
    window.addEventListener(BUDGETS_CHANGED_EVENT, reload);
    return () => window.removeEventListener(BUDGETS_CHANGED_EVENT, reload);
  }, [reload]);

  return { ...state, reload };
}
