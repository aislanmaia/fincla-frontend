import React from "react";

import { DebtDetailScreen } from "../features/debts/detail/DebtDetailScreen.jsx";

/** `/debts/$debtId` (B3). A organização e o id vêm do mapa `pages` do `App`. */
export function DebtDetailPage({ debtId, organizationId, isMobile = false }) {
  return <DebtDetailScreen key={`${organizationId}:${debtId}`} organizationId={organizationId} debtId={debtId} isMobile={isMobile} />;
}
