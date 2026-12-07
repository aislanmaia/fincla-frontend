// api/connector.ts — conexões de apps de IA (conector MCP)
import apiClient from './client';
import type {
  ConnectorGrant,
  ListConnectorAppsResponse,
  ListConnectorWritesResponse,
  UndoAllConnectorWritesRequest,
  UndoAllConnectorWritesResponse,
  UndoConnectorWriteResponse,
  CreatePersonalKeyRequest,
  CreatePersonalKeyResponse,
  ListConnectorGrantsResponse,
} from './types';

/** Conexões ativas do usuário (OAuth e chaves pessoais) e se ele pode gerar chave pessoal. */
export const listConnectorGrants = async (): Promise<ListConnectorGrantsResponse> => {
  const response = await apiClient.get<ListConnectorGrantsResponse>('/connector/grants');
  return response.data;
};

/** Conexões revogadas que fizeram ao menos uma escrita (mais recentes primeiro, máx. 50). */
export const listRevokedConnectorGrants = async (): Promise<ListConnectorGrantsResponse> => {
  const response = await apiClient.get<ListConnectorGrantsResponse>('/connector/grants', {
    params: { status: 'revoked' },
  });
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

/** Liga/desliga a escrita da conexão (`fincla.write`). Ligar só vale onde o usuário consentiu (`can_enable_write`). */
export const setConnectorGrantWriteEnabled = async (
  grantId: string,
  writeEnabled: boolean
): Promise<ConnectorGrant> => {
  const response = await apiClient.patch<ConnectorGrant>(`/connector/grants/${grantId}`, {
    write_enabled: writeEnabled,
  });
  return response.data;
};

/** Escritas feitas pela conexão (também revogada), da mais nova para a mais antiga. */
export const listConnectorWrites = async (
  grantId: string,
  params: { limit?: number; cursor?: string | null } = {}
): Promise<ListConnectorWritesResponse> => {
  const query: Record<string, string | number> = {};
  if (params.limit) query.limit = params.limit;
  if (params.cursor) query.cursor = params.cursor;
  const response = await apiClient.get<ListConnectorWritesResponse>(`/connector/grants/${grantId}/writes`, { params: query });
  return response.data;
};

/** Desfaz uma escrita. 409 = o registro mudou depois; 422 = sem volta segura. */
export const undoConnectorWrite = async (callId: number): Promise<UndoConnectorWriteResponse> => {
  const response = await apiClient.post<UndoConnectorWriteResponse>(`/connector/writes/${callId}/undo`);
  return response.data;
};

/** Um lote (até 50) do "desfazer tudo". Repita enquanto `has_more`, mandando `before_call_id = next_before_call_id`. */
export const undoAllConnectorWrites = async (
  grantId: string,
  body?: UndoAllConnectorWritesRequest
): Promise<UndoAllConnectorWritesResponse> => {
  const response = await apiClient.post<UndoAllConnectorWritesResponse>(
    `/connector/grants/${grantId}/writes/undo-all`,
    body ?? {}
  );
  return response.data;
};

/** Apps de IA com cartão próprio (Muse, Gemini): `client_id` (ou null) e `open_url` vêm daqui. */
export const listConnectorApps = async (): Promise<ListConnectorAppsResponse> => {
  const response = await apiClient.get<ListConnectorAppsResponse>('/connector/apps');
  return response.data;
};
