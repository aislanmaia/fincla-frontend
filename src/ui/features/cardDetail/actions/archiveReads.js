import apiClient from "../../../../api/client";
import { unwrapMoney } from "../../../../api/money";

/**
 * Leituras do arquivar cartão (BE-12, D93/D94) que o `CardActionsHost` faz sozinho. Ficam aqui, e não em `api/creditCards.ts`, porque a
 * camada de escrita (`useCardArchive`, P-F2) ainda não existe; quando existir, estas duas funções migram para lá sem mudar quem chama.
 */

/** `GET /credit-cards/{id}/counts` → `{ invoices_count, purchases_count }` (a resposta crua: quem lê decide o que fazer com número ausente). */
export const getCardCounts = async (cardId, organizationId) => (
  await apiClient.get(`/credit-cards/${cardId}/counts`, { params: { organization_id: organizationId } })
).data;

/** `GET /credit-cards?include_archived=true`, só os arquivados (`archived_at` preenchido). */
export const listArchivedCards = async (organizationId) => {
  const response = await apiClient.get("/credit-cards", { params: { organization_id: organizationId, include_archived: true } });
  return (unwrapMoney(response.data) ?? []).filter((card) => card?.archived_at != null);
};
