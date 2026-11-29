import { useCallback, useEffect, useRef, useState } from "react";
import { listCreditCards, getCurrentCreditCardInvoice, getCreditCardInvoice, markInvoicePaid, unmarkInvoicePaid } from "../../../api/creditCards";
import { buildEntries } from "./invoicesView.js";

const EMPTY = { status: "loading", entries: [], failedCards: 0 };

/**
 * Faturas a pagar de cada cartão (Visão Geral, #374). Independente do período do seletor.
 * Por cartão lê a fatura atual (aberta) e as do mês de hoje e do anterior (a FECHADA a pagar é
 * uma delas); fica a não paga com o menor vencimento. Fatura vazia = `null` = cartão fora.
 * `markPaid` / `undoPaid` mexem só na entrada em tela (sem recarregar), e a paga fica na lista
 * até a próxima leitura, para dar tempo de desfazer.
 */
export function useInvoicesOverview({ organizationId, enabled = true, today, refreshKey = 0 }) {
  const [state, setState] = useState(EMPTY);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [version, setVersion] = useState(0);
  const keyRef = useRef(null);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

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
    const [ty, tm] = today.split("-").map(Number);
    const prev = tm === 1 ? { y: ty - 1, m: 12 } : { y: ty, m: tm - 1 };

    (async () => {
      let cards;
      try {
        cards = (await listCreditCards(organizationId)) || [];
      } catch {
        if (!cancelled) setState({ status: "error", entries: [], failedCards: 0 });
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
      if (!cancelled) setState({ status: "ready", entries: buildEntries(reads), failedCards });
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, organizationId, today, refreshKey, version]);

  const patch = useCallback((cardId, changes) => {
    setState((s) => ({ ...s, entries: s.entries.map((e) => (e.cardId === cardId ? { ...e, ...changes } : e)) }));
  }, []);

  const markPaid = useCallback(async (entry) => {
    setBusyId(entry.cardId);
    setActionError(null);
    try {
      const res = await markInvoicePaid(entry.cardId, entry.year, entry.month, organizationId);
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
      await unmarkInvoicePaid(entry.cardId, entry.year, entry.month, organizationId);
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
