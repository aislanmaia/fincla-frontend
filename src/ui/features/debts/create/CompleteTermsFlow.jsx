import React from "react";

import { SectionError } from "../../cardHome/HubTile.jsx";
import { useDebt } from "../model/hooks/useDebt.js";
import { CompleteFlow } from "./CompleteFlow.jsx";

/**
 * Completar termos (E10 `contract_terms`): os mesmos passos de valor, taxa, sistema e parcelas do cadastro completo, sobre a dívida
 * que já existe. Reutilizável pelo detalhe (U5) e pela rota `/debts/new/complete?debt={id}`.
 */
export function CompleteTermsFlow({ organizationId, debtId, ...rest }) {
  const debt = useDebt({ organizationId, debtId });
  if (debt.status === "error") return <SectionError message="Não foi possível carregar a dívida." onRetry={debt.reload} />;
  if (debt.status !== "ready") return <div role="status" aria-busy="true" aria-label="Carregando dívida" />;
  return <CompleteFlow organizationId={organizationId} terms={{ debt: debt.data, reload: debt.reload }} {...rest} />;
}
