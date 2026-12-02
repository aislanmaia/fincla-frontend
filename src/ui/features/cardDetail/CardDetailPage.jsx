import { CommitmentsTab } from "../cardCommitments/CommitmentsTab.jsx";
import { CardLedgerTab } from "../cardTransactions/CardLedgerTab.jsx";
import { InvoicesTab } from "./InvoicesTab.jsx";

const TABS = { invoices: InvoicesTab, ledger: CardLedgerTab, commitments: CommitmentsTab };

/**
 * Casca de dentro do cartão: as três abas são rotas (`/cards/{id}/invoices/{y}/{m}`, `/transactions`,
 * `/commitments`) e `tab` diz qual está aberta. A moldura e as abas são preenchidas pelos tickets de tela.
 */
export function CardDetailPage({ tab, ...props }) {
  const Tab = TABS[tab];
  return <div data-testid="card-detail-page" data-tab={tab}>{Tab ? <Tab {...props} /> : null}</div>;
}
