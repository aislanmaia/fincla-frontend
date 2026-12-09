import React from "react";

import { DebtsListPage } from "../features/debts/list/DebtsListPage.jsx";

/** `/debts`: lista de dívidas (B1) e Vazio (B2). */
export function DebtsPage({ isMobile = false, organizationId }) {
  return <DebtsListPage isMobile={isMobile} organizationId={organizationId} />;
}
