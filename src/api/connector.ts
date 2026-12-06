// api/connector.ts — conexões de apps de IA (conector MCP)
import apiClient from './client';
import type {
  ConnectorGrant,
  CreatePersonalKeyRequest,
  CreatePersonalKeyResponse,
  ListConnectorGrantsResponse,
} from './types';

/** Conexões ativas do usuário (OAuth e chaves pessoais) e se ele pode gerar chave pessoal. */
export const listConnectorGrants = async (): Promise<ListConnectorGrantsResponse> => {
  const response = await apiClient.get<ListConnectorGrantsResponse>('/connector/grants');
  return response.data;
};

/** Pausa (`paused: true`) ou reativa uma conexão. Idempotente. */
export const setConnectorGrantPaused = async (
  grantId: string,
  paused: boolean
): Promise<ConnectorGrant> => {
  const response = await apiClient.patch<ConnectorGrant>(`/connector/grants/${grantId}`, { paused });
  return response.data;
};

/** Revoga na hora; o app perde o acesso. 204 sem corpo. */
export const revokeConnectorGrant = async (grantId: string): Promise<void> => {
  await apiClient.delete(`/connector/grants/${grantId}`);
};

/** Chave pessoal (teste interno). A chave só aparece nesta resposta. */
export const createPersonalKey = async (
  data: CreatePersonalKeyRequest
): Promise<CreatePersonalKeyResponse> => {
  const response = await apiClient.post<CreatePersonalKeyResponse>('/connector/personal-keys', data);
  return response.data;
};
