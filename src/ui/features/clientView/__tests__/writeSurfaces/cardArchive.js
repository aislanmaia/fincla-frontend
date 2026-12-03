/**
 * Linhas da tabela R11 (`clientAccountStrip.writeSurfaces.rtl.test.jsx`) da área "arquivar, arquivados e excluir cartão" (FE-T02).
 *
 * `ArchiveCardDialog`, `DeleteCardDialog` e `ArchivedCardsPanel` NÃO chegam a uma escrita da API sozinhos: recebem `onConfirm`,
 * `onUnarchive` e `loadCounts` por prop, e quem liga o PATCH `{archived}`/DELETE (o host, com o `useCardArchive` do P-F2) é quem
 * entra na tabela. Por isso esta tabela fica vazia hoje. A prova de que as três superfícies mostram a faixa do cliente (computador e
 * celular) é `cardHome/archive/__tests__/clientStrip.rtl.test.jsx`; a do botão "Excluir cartão" no `EditCardDialog` é o teste dele.
 */
export const WRITERS = {};
