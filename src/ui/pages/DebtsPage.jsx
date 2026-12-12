import React from "react";

import { DebtsListPage } from "../features/debts/list/DebtsListPage.jsx";
import { DebtCreatePage } from "./DebtCreatePage.jsx";

const StableDebtsListPage = React.memo(DebtsListPage);

/**
 * `/debts` e `/debts/new/{quick|complete}`: no computador a lista fica sempre montada no slot 0 (memoizada),
 * enquanto o modal de criação monta/desmonta por cima sem piscar nem refazer a lista ao mudar de URL.
 * No celular a tela inteira troca entre lista e página de cadastro.
 */
export function DebtsPage({ isMobile = false, organizationId, createMode = null }) {
  if (isMobile && createMode) {
    return <DebtCreatePage isMobile organizationId={organizationId} mode={createMode} />;
  }
  return (
    <>
      <StableDebtsListPage isMobile={isMobile} organizationId={organizationId} />
      {!isMobile && createMode ? (
        <DebtCreatePage isMobile={false} organizationId={organizationId} mode={createMode} overlayOnly />
      ) : null}
    </>
  );
}
