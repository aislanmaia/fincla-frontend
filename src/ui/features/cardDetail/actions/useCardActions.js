import { createContext, useContext } from "react";

/**
 * Contrato das ações de cartão (FE-T01, JN.01–JN.24). Toda tela de Cartões (tela inicial, faturas, extrato, compromissos)
 * chama estas funções e NÃO monta painel nem janela por conta própria: o `CardActionsHost` desenha a gaveta/janela (computador)
 * ou a folha (celular) e cuida de escrita, aviso com Desfazer (N38: sem cronômetro) e recarga dos blocos afetados.
 *
 * Tipos usados abaixo:
 *   Card        = cartão normalizado de `useCards` (precisa de `id`, `currency`, `account_id`, `description`/`brand`/`last4`).
 *   Invoice     = fatura normalizada por `toInvoice(raw, moeda, { today })` (sempre com `today` local).
 *   Transaction = transação de cartão da listagem (`useCardTransactions`), com `installment_info[0]` quando parcelada.
 *
 * Cada `open*` devolve `void`, fecha qualquer outra superfície aberta pelo host e avisa o aviso atual que um fluxo foi aberto
 * (`notices.leave("flow-opened")`, N38). Nenhuma lança: argumento faltando é ignorado e `active` continua `null`.
 *
 * @typedef {Object} CardActions
 * @property {null | { kind: "purchase" | "mark-paid" | "move" | "delete" | "refund" | "reconcile", args: object }} active
 *   Superfície aberta agora (ou `null`). Só uma por vez.
 * @property {(args: { card: object, transaction: object, invoice?: object }) => void} openPurchase
 *   JN.01–JN.16 / JN.22: gaveta (computador) ou folha (celular) "corrigir uma compra": categoria e descrição (Salvar), "Ver as N parcelas",
 *   Mover, Lançar estorno, Excluir a compra.
 * @property {(args: { card: object, invoice: object }) => void} openMarkPaid
 *   JN.18 / JN.23 (N37): data ≤ hoje (T159), "Pago com a conta" só na moeda do cartão (padrão `card.account_id`), valor = total, só leitura.
 *   Só fatura fechada ou vencida (a tela não oferece em aberta/paga).
 * @property {(args: { card: object, rows: object[], scope?: "single" | "following", invoice?: object }) => void} openMoveInstallment
 *   JN.19 (N36, N36a): `rows` = parcelas escolhidas (1 = do painel; várias = lote T7); à vista é ignorada. `scope` inicial opcional.
 * @property {(args: { card: object, transaction: object }) => void} openDeletePurchase
 *   JN.16 / JN.24 (N36a): sem parcela em fatura paga exclui direto com Desfazer; com parcela paga abre a confirmação antes.
 * @property {(args: { card: object, transaction: object }) => void} openRefund
 *   Lançar estorno de uma compra: delega a `onNewRefund` do host (o formulário de estorno é de FE-F07/App), pré-configurado a partir da compra.
 * @property {(args: { card: object, invoice?: object }) => void} openReconcile
 *   JN.21: "Conciliar fatura"; só dono/consultor (`canReconcile`); sem papel, não abre.
 * @property {(args: { card: object }) => void} openArchiveCard
 *   TI.101/TI.102: "Arquivar {cartão}?" com as contagens do servidor e o aviso de fatura em aberto/vencida (calculado pelo host). Escreve pelo `useCardArchive`.
 * @property {() => void} openArchivedCards
 *   TI.104/TI.105: a gaveta "Cartões arquivados" (esqueleto e "Tentar de novo" em §5); "Desarquivar" pelo `useCardArchive`.
 * @property {() => void} close   Fecha a superfície aberta; NÃO apaga o aviso com Desfazer.
 * @property {{ notice: object | null, undo: () => Promise<unknown>, notify: Function, leave: Function }} notices
 *   O aviso TO.01 com Desfazer (`useUndoNotice`).
 */

export const ACTION_KINDS = Object.freeze({
  purchase: "purchase",
  markPaid: "mark-paid",
  move: "move",
  delete: "delete",
  refund: "refund",
  reconcile: "reconcile",
  archive: "archive",
  archived: "archived",
});

export const CardActionsContext = createContext(null);

/**
 * As funções de abrir painel e janelas (ver `CardActions` acima). Só vale dentro de `CardActionsHost`; fora dele é erro de
 * montagem da tela (lança na hora, não em um clique).
 * @returns {CardActions}
 */
export function useCardActions() {
  const value = useContext(CardActionsContext);
  if (!value) throw new Error("useCardActions precisa estar dentro de <CardActionsHost>");
  return value;
}
