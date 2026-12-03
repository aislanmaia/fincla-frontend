/**
 * Linhas da tabela R11 (`clientAccountStrip.writeSurfaces.rtl.test.jsx`) da área "FE-T07/T08 (aba Extrato)".
 * Cada arquivo `.jsx` novo da área que chega a uma escrita da API entra aqui com a faixa que desenha
 * (`{ strip: [ids das superfícies] }`), ou `{ exempt }` / `{ readonly }` com o motivo.
 *
 * O Extrato não desenha janela própria: abre as compartilhadas. A prova de que cada janela DESTA aba mostra a faixa do cliente
 * (trocar categoria, excluir com fatura paga/parcela, Assistente, mover e o painel da compra) é
 * `cardTransactions/__tests__/LedgerTab.clientStrip.rtl.test.jsx`, que monta a aba dentro da visão do cliente.
 */
export const WRITERS = {
  // Trocar categoria em lote (PATCH /transactions/bulk), "Aplicar sugestão" do Assistente e a confirmação de excluir em lote.
  "features/cardTransactions/CardLedgerTab.jsx": { strip: ["ledger-categorize", "ledger-assistant", "ledger-move-installment"] },
};
