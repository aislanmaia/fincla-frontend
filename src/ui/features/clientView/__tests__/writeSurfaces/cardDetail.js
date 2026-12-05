/**
 * Linhas da tabela R11 (`clientAccountStrip.writeSurfaces.rtl.test.jsx`) da área "FE-T05/T06 (moldura e aba Faturas)".
 * Cada arquivo `.jsx` novo da área que chega a uma escrita da API entra aqui com a faixa que desenha
 * (`{ strip: [ids das superfícies] }`), ou `{ exempt }` / `{ readonly }` com o motivo.
 *
 * A moldura e a aba não desenham janela própria: abrem as janelas compartilhadas, e cada uma delas já tem a faixa do cliente
 * na tabela (e a tela é provada na rota do cliente em `App.clientView.rtl.test.jsx`, `/cards/<id>/invoices/2026/11`).
 */
export const WRITERS = {
  // Editar cartão (salvar, "Excluir cartão") e as notas do cartão; arquivar/marcar paga passam pelo `CardActionsHost`.
  "features/cardDetail/CardDetailPage.jsx": { strip: ["card-edit", "card-notes"] },
  // Anotação da fatura (PUT) na janela de notas e marcar/desfazer pagamento nos controles da fatura.
  "features/cardDetail/InvoicesTab.jsx": { strip: ["card-notes", "invoice-pay-controls"] },
};
