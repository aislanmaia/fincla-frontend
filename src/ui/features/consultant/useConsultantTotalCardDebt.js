import { useEffect, useState } from "react";

import { getTotalCreditCardDebt } from "../../../api/consultant";
import { handleApiError } from "../../../api/client";

const EMPTY = {
  loading: false,
  error: "",
  totalDebt: null,
  totalLoansDebt: null,
  totalDebtWithLoans: null,
  loansComplete: true,
  hasLoansFields: false,
  loansByClient: undefined,
  currency: null,
  converted: false,
  hasLoaded: false,
};

const numberOrNull = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));

/**
 * Carrega `GET /v1/consultant/total-credit-card-debt` para o KPI "Dívidas e cartões"
 * do Insights e do PDF. `totalDebt` é SÓ a dívida de cartão (faturas em aberto); as
 * dívidas e o total vêm em `totalLoansDebt` e `totalDebtWithLoans` (cartões + dívidas),
 * e `loansComplete === false` diz que alguma dívida ficou fora da conta (o número é um
 * piso). `hasLoansFields` é `false` numa API anterior, que só manda os cartões: aí o
 * KPI volta a ser "Dívida de cartão" (`debtsAndCardsKpi`). Mesmo
 * padrão dos hooks do consultor. `totalDebt` fica `null` até carregar (distingue
 * "buscando" de "R$ 0 real") — e continua `null` quando o backend não soube somar:
 * ausência nunca vira zero. `converted` (fincla-api#505): o backend converteu para
 * `currency`, a moeda de leitura. Sem ele (API anterior) `currency` é só o RÓTULO de
 * uma soma não convertida — ver `aggregateCurrency` antes de escrevê-lo (#314).
 */
export function useConsultantTotalCardDebt({ enabled = true } = {}) {
  const [state, setState] = useState(EMPTY);

  useEffect(() => {
    if (!enabled) {
      setState(EMPTY);
      return undefined;
    }
    let cancelled = false;
    setState({ ...EMPTY, loading: true });
    getTotalCreditCardDebt()
      .then((data) => {
        if (cancelled) return;
        setState({
          loading: false,
          error: "",
          totalDebt: numberOrNull(data.total_debt),
          totalLoansDebt: numberOrNull(data.total_loans_debt),
          totalDebtWithLoans: numberOrNull(data.total_debt_with_loans),
          loansComplete: data.loans_complete !== false,
          hasLoansFields: data.total_debt_with_loans !== undefined,
          // `undefined` numa API anterior (campo ausente); `null` = a API não conseguiu ler as dívidas dos
          // clientes (NÃO é "sem dívidas"); `[]` = leitura ok e nenhuma dívida ativa na carteira.
          loansByClient: Array.isArray(data.loans_by_client)
            ? data.loans_by_client.map((c) => ({ ...c, loans_debt: numberOrNull(c.loans_debt) }))
            : data.loans_by_client === null ? null : undefined,
          currency: data.currency ?? null,
          converted: Boolean(data.converted),
          hasLoaded: true,
        });
      })
      .catch((err) => {
        if (!cancelled) setState({ ...EMPTY, error: handleApiError(err), hasLoaded: true });
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return state;
}
