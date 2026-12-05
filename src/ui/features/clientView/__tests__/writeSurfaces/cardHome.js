/**
 * Linhas da tabela R11 (`clientAccountStrip.writeSurfaces.rtl.test.jsx`) da área "FE-T03/T04 (tela inicial)".
 * Cada arquivo `.jsx` novo da área que chega a uma escrita da API entra aqui com a faixa que desenha
 * (`{ strip: [ids das superfícies] }`), ou `{ exempt }` / `{ readonly }` com o motivo.
 *
 * A tela inicial escreve só por duas janelas que já existem e já desenham a faixa do cliente: "Adicionar cartão" (`card-add`,
 * CreateCardDialog) e "Editar cartão" (`card-edit`, EditCardDialog: Ajustes do cartão, Informar/Editar limite). As janelas de
 * pagar, mover e excluir vêm do `CardActionsHost` (FE-T01) e têm as linhas delas em `cardActions.js`.
 */
export const WRITERS = {
  "features/cardHome/CardHomePage.jsx": { strip: ["card-add", "card-edit"] },
};
