import { useCallback } from "react";
import { moveInstallmentToInvoice } from "../../../../../api/creditCards";
import { moveNoticeText } from "../undo.js";
import { afterWrite, useAction } from "./useUndoNotice.js";

export const MOVE_FAILED = "Não foi possível mover a parcela.";
export const MOVE_PURCHASE_FAILED = "Não foi possível mover a compra.";

/**
 * Mover parcela (JN.19): `scope` "single" (só esta) ou "following" (esta e as próximas, BE-6). Destino = origem não faz pedido.
 * Sucesso: aviso "Parcela {n} do {compra} movida para {mês}" (ou "{n} parcelas movidas…") com Desfazer = `move-invoice` de volta
 * para a fatura de origem, com o MESMO `scope`; memória esquecida e só os blocos de `reload` recarregados.
 * Fatura paga na origem ou no destino (`originPaid`/`targetPaid`, BE-7: a parcela assume a situação do destino e o saldo da conta que pagou muda):
 * a recarga inclui `reloadAccounts` (saldo das contas), no mover e no Desfazer. Não há mais 409 de fatura paga: toda falha é a mensagem abaixo.
 * À vista (`n` nulo): aviso "{compra} movida para {mês}" e erro "Não foi possível mover a compra.".
 * Erro: "Não foi possível mover a parcela." e a tela não muda.
 */
export function useMoveInstallment({ organizationId, card, notices, reload = [], reloadAccounts = [] }) {
  const action = useAction();

  const move = useCallback(async ({ transactionId, n = null, purchase, origin, target, scope = "single", count = 1, originPaid = false, targetPaid = false }) => {
    if (origin.year === target.year && origin.month === target.month) return { ok: false, skipped: true };
    notices.leave("mutation-started");
    const body = (to) => ({ target_year: to.year, target_month: to.month, scope });
    const result = await action.run(() => moveInstallmentToInvoice(card.id, transactionId, organizationId, body(target)), () => (n == null ? MOVE_PURCHASE_FAILED : MOVE_FAILED));
    if (!result.ok) return result;
    const reloads = originPaid || targetPaid ? [...reload, ...reloadAccounts] : reload;
    afterWrite(organizationId, reloads);
    notices.notify({
      id: `move:${card.id}:${transactionId}:${target.year}-${target.month}`,
      text: moveNoticeText({ count, n, purchase, month: target.month }),
      undo: { run: async () => { await moveInstallmentToInvoice(card.id, transactionId, organizationId, body(origin)); afterWrite(organizationId, reloads); } },
    });
    return result;
  }, [action.run, card?.id, organizationId, notices, reload, reloadAccounts]);

  /**
   * Lote (A2): `items` = [{ transactionId, n, purchase, origin }] para o MESMO `target`/`scope`, em ordem. UM aviso ("{n} parcelas movidas
   * para {mês}") cujo Desfazer devolve TODAS as que foram, em ordem inversa, cada uma à sua origem. Falha na k-ésima: para, devolve
   * "Não foi possível mover a parcela." e o aviso (com Desfazer) cobre só as k−1 que já foram. Quem já está no destino fica de fora.
   */
  const moveMany = useCallback(async ({ items, target, scope = "single", originPaid = false, targetPaid = false }) => {
    const todo = (items ?? []).filter((item) => !(item.origin.year === target.year && item.origin.month === target.month));
    if (todo.length === 0) return { ok: false, skipped: true };
    notices.leave("mutation-started");
    const body = (to) => ({ target_year: to.year, target_month: to.month, scope });
    const reloads = originPaid || targetPaid ? [...reload, ...reloadAccounts] : reload;
    const done = [];
    const announce = () => {
      if (done.length === 0) return;
      const first = done[0];
      notices.notify({
        id: `move:${card.id}:${done.map((d) => d.transactionId).join(",")}:${target.year}-${target.month}`,
        text: moveNoticeText({ count: done.length, n: first.n, purchase: first.purchase, month: target.month }),
        // Se uma devolução falha no meio, as que já voltaram recarregam os blocos mesmo assim (o erro segue para o aviso).
        undo: { run: async () => {
          try {
            for (const d of [...done].reverse()) await moveInstallmentToInvoice(card.id, d.transactionId, organizationId, body(d.origin));
          } finally {
            afterWrite(organizationId, reloads);
          }
        } },
      });
    };
    const result = await action.run(async () => {
      for (const item of todo) {
        try { await moveInstallmentToInvoice(card.id, item.transactionId, organizationId, body(target)); } catch (error) { throw Object.assign(error ?? new Error("move"), { moved: done.length }); }
        done.push(item);
      }
    }, () => MOVE_FAILED);
    if (done.length > 0) afterWrite(organizationId, reloads);
    announce();
    return { ...result, moved: done.length };
  }, [action.run, card?.id, organizationId, notices, reload, reloadAccounts]);

  return { move, moveMany, pending: action.pending, error: action.error };
}
