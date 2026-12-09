import React from "react";
import { useRouter } from "@tanstack/react-router";

import { DebtsListPage } from "../features/debts/list/DebtsListPage.jsx";
import { QuickCreateFlow } from "../features/debts/create/QuickCreateFlow.jsx";

/**
 * Cadastros de dívida (`/debts/new/quick` e `/debts/new/complete`). Computador: janela sobre a lista; celular: página.
 * `navigate(path)` vem de quem monta (testes) ou do roteador.
 */
export function DebtCreatePage({ isMobile = false, organizationId, mode, navigate: navigateProp = null }) {
  const router = useRouter({ warn: false });
  const navigate = React.useCallback((path) => {
    if (navigateProp) navigateProp(path);
    else router?.navigate({ to: path });
  }, [navigateProp, router]);
  const flow = mode === "quick"
    ? <QuickCreateFlow organizationId={organizationId} isMobile={isMobile} navigate={navigate} router={router} />
    : <div data-page="debtCreate" data-mode={mode} />;
  // Computador: a lista fica atrás da janela. Celular: o cadastro é uma página.
  if (isMobile) return flow;
  return (
    <>
      <DebtsListPage isMobile={false} organizationId={organizationId} navigate={navigate} />
      {flow}
    </>
  );
}
