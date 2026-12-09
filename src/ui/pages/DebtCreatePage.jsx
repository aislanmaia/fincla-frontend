import React from "react";
import { useRouter } from "@tanstack/react-router";

import { DebtsListPage } from "../features/debts/list/DebtsListPage.jsx";
import { CompleteCreateFlow } from "../features/debts/create/CompleteCreateFlow.jsx";
import { CompleteTermsFlow } from "../features/debts/create/CompleteTermsFlow.jsx";
import { QuickCreateFlow } from "../features/debts/create/QuickCreateFlow.jsx";

/**
 * Cadastros de dívida (`/debts/new/quick` e `/debts/new/complete`). Computador: janela sobre a lista; celular: página.
 * `navigate(path)` vem de quem monta (testes) ou do roteador.
 */
/** `?debt={id}` (completar termos): do roteador ou, sem ele, da URL. */
function useTermsDebtId(router, override) {
  if (override) return override;
  const fromRouter = router?.state?.location?.search?.debt;
  if (fromRouter) return String(fromRouter);
  return typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("debt");
}

export function DebtCreatePage({ isMobile = false, organizationId, mode, navigate: navigateProp = null, debtId = null }) {
  const router = useRouter({ warn: false });
  const navigate = React.useCallback((path) => {
    if (navigateProp) navigateProp(path);
    else router?.navigate({ to: path });
  }, [navigateProp, router]);
  const termsDebt = useTermsDebtId(router, debtId);
  let flow = <div data-page="debtCreate" data-mode={mode} />;
  if (mode === "quick") flow = <QuickCreateFlow organizationId={organizationId} isMobile={isMobile} navigate={navigate} router={router} />;
  else if (mode === "complete" && termsDebt) flow = <CompleteTermsFlow organizationId={organizationId} debtId={termsDebt} isMobile={isMobile} navigate={navigate} router={router} />;
  else if (mode === "complete") flow = <CompleteCreateFlow organizationId={organizationId} isMobile={isMobile} navigate={navigate} router={router} />;
  // Computador: a lista fica atrás da janela. Celular: o cadastro é uma página.
  if (isMobile) return flow;
  return (
    <>
      <DebtsListPage isMobile={false} organizationId={organizationId} navigate={navigate} />
      {flow}
    </>
  );
}
