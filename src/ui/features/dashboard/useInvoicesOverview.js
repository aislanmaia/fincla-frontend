import { useCallback, useEffect, useState } from "react";
import { listCreditCards, getCurrentCreditCardInvoice, getCreditCardInvoice, markInvoicePaid, unmarkInvoicePaid } from "../../../api/creditCards";
import { buildEntries } from "./invoicesView.js";

const NO_ENTRIES = [];
const LOADING = { status: "loading", entries: NO_ENTRIES, failedCards: 0 };
const IDLE = { status: "idle", entries: NO_ENTRIES, failedCards: 0 };

/**
 * Faturas a pagar de cada cartão (Visão Geral, #374). Independente do período do seletor.
 * Por cartão lê a fatura atual (aberta) e as do mês de hoje e do anterior (a FECHADA a pagar é
 * uma delas); fica a não paga com o menor vencimento. Fatura vazia = `null` = cartão fora.
 * É a FONTE ÚNICA das faturas da tela: o card, os avisos e a frase/ação do topo leem daqui.
 * `markPaid` / `undoPaid` mexem só na entrada em tela (sem recarregar), e a paga fica na lista
 * até a próxima leitura, para dar tempo de desfazer.
 */
export function useInvoicesOverview({ organizationId, enabled = true, today, refreshKey = 0 }) {
  const live = Boolean(enabled && organizationId && today);
  const key = live ? `${organizationId}|${today}` : null;
  // O dado carrega a chave de quem o leu e a chave é conferida NO RENDER: com outra organização (ou outro
  // dia) o que estava em tela não aparece nem por um quadro (padrão do `useCardHubData`).
  const [stored, setStored] = useState({ key: null, ...LOADING });
  const state = !live ? IDLE : stored.key === key ? stored : LOADING;
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!live) return undefined;
    let cancelled = false;
    const [ty, tm] = today.split("-").map(Number);
    const prev = tm === 1 ? { y: ty - 1, m: 12 } : { y: ty, m: tm - 1 };
    const done = (next) => { if (!cancelled) setStored({ key, ...next }); };

    (async () => {
      let cards;
      try {
        cards = (await listCreditCards(organizationId)) || [];
      } catch {
        done({ status: "error", entries: NO_ENTRIES, failedCards: 0 });
        return;
      }
      let failedCards = 0;
      const reads = await Promise.all(
        cards.map(async (card) => {
          try {
            const list = await Promise.all([
              getCurrentCreditCardInvoice(card.id, organizationId, { emptyAsNull: true }),
              getCreditCardInvoice(card.id, ty, tm, organizationId, { emptyAsNull: true }),
              getCreditCardInvoice(card.id, prev.y, prev.m, organizationId, { emptyAsNull: true }),
            ]);
            const seen = new Set();
            const invoices = list.filter((i) => i && !seen.has(i.month) && seen.add(i.month));
            return { card, invoices };
          } catch {
            failedCards += 1;
            return { card, invoices: [] };
          }
        }),
      );
      done({ status: "ready", entries: buildEntries(reads), failedCards });
    })();
    return () => {
      cancelled = true;
    };
  }, [live, key, organizationId, today, refreshKey, version]);

  const patch = useCallback((cardId, changes) => {
    setStored((s) => (s.key === key ? { ...s, entries: s.entries.map((e) => (e.cardId === cardId ? { ...e, ...changes } : e)) } : s));
  }, [key]);

  const markPaid = useCallback(async (entry) => {
    setBusyId(entry.cardId);
    setActionError(null);
    try {
      const res = await markInvoicePaid(entry.cardId, entry.year, entry.month, organizationId, today);
      patch(entry.cardId, { status: "paid", paidDate: res?.paid_date ?? today, wasStatus: entry.status });
      return true;
    } catch {
      setActionError("Não foi possível marcar a fatura como paga. Tente de novo.");
      return false;
    } finally {
      setBusyId(null);
    }
  }, [organizationId, patch, today]);

  const undoPaid = useCallback(async (entry) => {
    setBusyId(entry.cardId);
    setActionError(null);
    try {
      await unmarkInvoicePaid(entry.cardId, entry.year, entry.month, organizationId, today);
      patch(entry.cardId, { status: entry.wasStatus ?? "closed", paidDate: null });
      return true;
    } catch {
      setActionError("Não foi possível desfazer o pagamento. Tente de novo.");
      return false;
    } finally {
      setBusyId(null);
    }
  }, [organizationId, patch]);

  return { ...state, busyId, actionError, markPaid, undoPaid, reload };
}
