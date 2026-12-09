// api/push.ts — notificações push de fatura (Web Push). Contrato: GET /push/config, POST/DELETE /push/subscriptions, GET /push/badge.
import apiClient from './client';

export interface PushConfig {
  enabled: boolean;
  vapid_public_key: string | null;
}

export interface PushSubscriptionPayload {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  user_agent: string;
}

export const getPushConfig = async (): Promise<PushConfig> => {
  const response = await apiClient.get<Partial<PushConfig>>('/push/config');
  return { enabled: response.data?.enabled === true, vapid_public_key: response.data?.vapid_public_key ?? null };
};

/** Upsert por endpoint. */
export const registerPushSubscription = async (payload: PushSubscriptionPayload): Promise<{ id: string }> => {
  const response = await apiClient.post<{ id: string }>('/push/subscriptions', payload);
  return response.data;
};

/**
 * Idempotente. `token` serve ao logout: o token é lido antes de ser apagado e enviado explicitamente,
 * para o pedido sair autenticado mesmo depois do `localStorage` limpo.
 */
export const removePushSubscription = async (endpoint: string, options: { token?: string | null } = {}): Promise<void> => {
  await apiClient.delete('/push/subscriptions', {
    data: { endpoint },
    ...(options.token ? { headers: { Authorization: `Bearer ${options.token}` }, skipAuthExpired: true } : {}),
  });
};

/** Faturas vencendo em até 3 dias + vencidas, não pagas. */
export const getPushBadge = async (): Promise<{ count: number }> => {
  const response = await apiClient.get<{ count?: number }>('/push/badge');
  const count = Number(response.data?.count);
  return { count: Number.isFinite(count) && count > 0 ? Math.floor(count) : 0 };
};
