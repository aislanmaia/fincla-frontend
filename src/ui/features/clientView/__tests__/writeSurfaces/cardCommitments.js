/**
 * Linhas da tabela R11 (`clientAccountStrip.writeSurfaces.rtl.test.jsx`) da área "FE-T09/T10 (aba Compromissos)".
 * Cada arquivo `.jsx` novo da área que chega a uma escrita da API entra aqui com a faixa que desenha
 * (`{ strip: [ids das superfícies] }`), ou `{ exempt }` / `{ readonly }` com o motivo.
 *
 * A aba escreve só pelas assinaturas (`useRecurringChargeActions`): "Entendi", "Continuo usando", "Uso pouco" e "Não é assinatura"
 * são um clique, sem janela nem pergunta, e cada um deixa o aviso com Desfazer; o lugar da faixa do cliente é a faixa do topo.
 * A gaveta de detalhe da assinatura (`RecurringChargeSheet`) abre num `SideDrawer` com `writes="change"` e mostra a faixa; ela
 * recebe as ações por prop e não chega a uma escrita sozinha. No celular (FE-T10) as folhas "Detalhe da assinatura"
 * (`RecurringChargeSheet`), "Assinatura encontrada" (`RecurringFoundSheet`) e "Período" (`PeriodSheet`) são `BottomSheet native` com
 * `writes="change"` (faixa do cliente); `RecurringChargesList` e as listas só leem e abrem as folhas. Mover, estornar e excluir compra vêm do `CardActionsHost` (cardActions.js).
 */
export const WRITERS = {
  "features/cardCommitments/CommitmentsTab.jsx": { exempt: "one click, covered by the top band" },
};
