import { monthName } from "./format.js";

/** N38: o aviso com "Desfazer" não tem cronômetro. */
export const createUndoState = () => ({ notice: null });

const LEAVING = new Set(["mutation-started", "flow-opened", "route-changed", "undo-clicked"]);

/**
 * Fila do aviso (um só). Entra com `notify`; sai na próxima ação (outra mutação, outro fluxo, troca de rota) ou ao clicar
 * em "Desfazer". Eventos de tempo (`tick`, `timeout`…) e desconhecidos não mudam nada. Quem executa o `notice.undo`
 * lê o estado ANTERIOR ao "undo-clicked".
 * @param {{notice: null | {id: unknown, text: string, undo: object | null}}} state
 */
export function undoReducer(state, event) {
  if (event?.type === "notify") return { notice: event.notice };
  if (LEAVING.has(event?.type)) return state.notice ? { notice: null } : state;
  return state;
}

/** TO.01: "Parcela 3 do Notebook movida para dezembro" · "4 parcelas movidas para dezembro" · à vista (`n` nulo): "Café movida para dezembro". */
export function moveNoticeText({ count, n, purchase, month }) {
  if (count === 1 && n == null) return `${purchase} movida para ${monthName(month)}`;
  return count === 1 ? `Parcela ${n} do ${purchase} movida para ${monthName(month)}` : `${count} parcelas movidas para ${monthName(month)}`;
}
export const paidNoticeText = ({ month, cardName }) => `Fatura de ${monthName(month)} do ${cardName} marcada como paga`;
export function deleteNoticeText({ count, installment = false }) {
  if (count === 1) return installment ? "Compra parcelada excluída" : "Lançamento excluído";
  return `${count} lançamentos excluídos`;
}
