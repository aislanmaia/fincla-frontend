/**
 * Linhas da tabela R11 (`clientAccountStrip.writeSurfaces.rtl.test.jsx`) da área "JN/CM (painel da compra, janelas e ações do cartão)".
 * Cada arquivo `.jsx` novo da área que chega a uma escrita da API entra aqui com a faixa que desenha
 * (`{ strip: [ids das superfícies] }`), ou `{ exempt }` / `{ readonly }` com o motivo.
 *
 * Os ids abaixo são os que a tabela compartilhada já conhece (a mais próxima de cada escrita). A prova de que CADA janela e folha
 * desta área mostra a faixa do cliente (painel, marcar como paga, mover, excluir com fatura paga e conferir; computador e
 * celular) é `cardDetail/actions/__tests__/clientStrip.rtl.test.jsx`, que monta o `CardActionsHost` dentro da visão do cliente.
 */
export const WRITERS = {
  // Abre e escreve as janelas: marcar como paga, mover e excluir (com Desfazer).
  "features/cardDetail/actions/CardActionsHost.jsx": { strip: ["invoice-pay-controls", "ledger-move-installment"] },
  // Salva categoria e descrição das N parcelas.
  "features/cardDetail/actions/PurchasePanel.jsx": { strip: ["ledger-categorize"] },
};
