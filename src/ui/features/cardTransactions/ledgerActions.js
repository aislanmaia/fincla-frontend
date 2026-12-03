import { refusalReason } from "../../../api/apiError";
import { bulkCategorizeTransactions } from "../../../api/transactions";
import { moveInstallmentToInvoice } from "../../../api/creditCards";
import { toCents } from "../cards/model/format.js";
import { invoiceKey, paidInvoiceEffects } from "../cards/model/moveInstallment.js";
import { moveBefore } from "../cardDetail/actions/MoveInstallmentDialog.jsx";
import { installmentOf, signedCents } from "./ledgerModel.js";

/** O passo que o servidor recusou (422 `detail.message`: aporte de meta, conta encerrada…), ou `null` quando não há mensagem. */
export function serverRefusal(error) {
  const message = error?.response?.data?.detail?.message;
  return error?.response?.status === 422 && typeof message === "string" && message.trim() ? message : null;
}

/** Aviso quando o lote parou no meio: o que já foi para a lixeira pode voltar pelo Desfazer (texto sem SPEC: lista do Owner). */
export const PARTIAL_DELETE_NOTICE = "Não foi possível excluir todos os lançamentos. Os já excluídos podem ser desfeitos.";

/**
 * N36a para o lote: as faturas PAGAS que mudam ao excluir estas linhas. Excluir uma parcela leva a COMPRA inteira, então cada série
 * entra pelo inventário (`inventories[series_id]` = as linhas da série lidas do servidor, completas), uma vez só; a linha à vista entra
 * pelo valor com sinal (estorno/receita ao contrário: excluir sobe a fatura). `null` = não dá para saber (inventário incompleto, linha sem
 * fatura, fatura anterior ao histórico lido): quem chama pergunta SEM linhas de efeito. `[]` = nenhuma paga.
 */
export function selectionDeleteEffects({ rows, inventories, history, window, accountNames = {}, cardAccountId = null, currency }) {
  if (window == null) return null;
  const before = moveBefore({ history, byInvoice: [] });
  const deltas = {};
  const seen = new Set();
  const add = (invoice, cents) => {
    if (!invoice || invoice.year == null || invoice.month == null || cents == null) return false;
    const key = invoiceKey(invoice);
    if (key < window) return false;
    if (before[key]?.status === "paid") deltas[key] = (deltas[key] ?? 0) - cents;
    return true;
  };
  for (const row of rows) {
    const part = installmentOf(row);
    if (part) {
      const sid = row.series_id == null ? null : String(row.series_id);
      if (sid == null) return null;
      if (seen.has(sid)) continue;
      seen.add(sid);
      const series = inventories?.[sid];
      if (!Array.isArray(series) || series.length !== part.total_installments) return null;
      for (const r of series) if (!add(r.invoice, toCents((installmentOf(r) ?? { amount: r.value }).amount))) return null;
    } else if (!add(row.invoice, signedCents(row))) return null;
  }
  return paidInvoiceEffects({ deltas, before, accountNames, cardAccountId, currency });
}


/**
 * Roda uma ação por linha sem parar na primeira falha; devolve quem passou, quem falhou e a causa das recusas
 * do servidor (`reason`, sem repetição). Se só parte das falhas tem causa, o resto avisa que pode funcionar de novo.
 */
async function eachRow(rows, action) {
  const results = await Promise.allSettled(rows.map(action));
  const reasons = results.filter((result) => result.status === "rejected").map((result) => refusalReason(result.reason));
  const known = [...new Set(reasons.filter(Boolean))];
  const partial = known.length > 0 && reasons.some((reason) => !reason);
  return {
    done: rows.filter((_, index) => results[index].status === "fulfilled"),
    failed: rows.filter((_, index) => results[index].status === "rejected"),
    reason: known.length === 0 ? "" : `${known.join(" ")}${partial ? " As demais falharam por outro motivo; tente novamente." : ""}`,
  };
}

/** O servidor aceita de 1 a 200 lançamentos por pedido. */
export const BULK_MAX_IDS = 200;

const BULK_REASONS = {
  not_found: "um dos lançamentos não existe mais",
  category_not_allowed_for_type: "a categoria escolhida não aceita o tipo de um dos lançamentos",
  detail_tag_outside_category: "um lançamento tem uma etiqueta de detalhe de outra categoria; ajuste-o sozinho",
  invalid_category: "a categoria escolhida não está mais disponível",
};
const BULK_REASONS_SHOWN = 3;

/**
 * Por que o servidor recusou o lote (nada daquele pedido foi alterado), nomeando o lançamento quando o servidor
 * aponta um da seleção ("outra parcela da mesma compra" quando é uma que não foi enviada). Poucos motivos aparecem;
 * o resto vira contagem. Motivo desconhecido ainda diz que foi recusa — repetir não resolve.
 */
function bulkRefusalReason(error, rows, anythingCommitted) {
  const detail = error?.response?.data?.detail;
  if (error?.response?.status !== 422 || detail?.code !== "bulk_rejected" || !Array.isArray(detail.failures)) return refusalReason(error);
  const parts = [...new Set(detail.failures.map((failure) => {
    const reason = BULK_REASONS[failure.reason] ?? "o servidor recusou um dos lançamentos";
    if (failure.id == null) return reason;
    const row = rows.find((entry) => entry.id === failure.id);
    return `${reason} (${row ? row.description : "outra parcela da mesma compra"})`;
  }))];
  const shown = parts.slice(0, BULK_REASONS_SHOWN).join("; ");
  const more = parts.length > BULK_REASONS_SHOWN ? ` e mais ${parts.length - BULK_REASONS_SHOWN}` : "";
  return `${anythingCommitted ? "Este bloco não foi alterado" : "Nada foi alterado"}: ${shown}${more}.`;
}

/**
 * Troca só a categoria (as demais etiquetas ficam) pelo lote do servidor. Cada pedido é tudo ou nada, mas a
 * seleção acima de 200 vai em pedidos sequenciais: uma recusa ou queda num bloco posterior NÃO desfaz os anteriores
 * (ficam em `done`, e a tela diz quantos já foram). Para na primeira falha; o que não foi enviado fica entre os que
 * falharam, e tentar de novo reenvia só esses. `updated` conta o que o servidor efetivamente alterou (uma compra
 * parcelada é reetiquetada inteira, então pode passar do que foi selecionado).
 */
export async function categorizeRows({ rows, categoryId, organizationId }) {
  const done = [];
  let updated = 0;
  for (let start = 0; start < rows.length; start += BULK_MAX_IDS) {
    const chunk = rows.slice(start, start + BULK_MAX_IDS);
    try {
      const response = await bulkCategorizeTransactions(organizationId, chunk.map((row) => row.id), String(categoryId));
      done.push(...chunk);
      updated += Number.isFinite(response?.count) ? response.count : chunk.length;
    } catch (error) {
      return { done, failed: rows.slice(start), updated, reason: bulkRefusalReason(error, rows, done.length > 0) };
    }
  }
  return { done, failed: [], updated, reason: "" };
}

/** Só parcelas de compra parcelada podem mudar de fatura; as demais linhas são ignoradas aqui. */
export function moveRows({ rows, cardId, organizationId, year, month }) {
  return eachRow(rows, (row) => moveInstallmentToInvoice(cardId, row.id, organizationId, { target_year: year, target_month: month }));
}
