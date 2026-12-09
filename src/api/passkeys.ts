// api/passkeys.ts — entrar com Face ID / digital (WebAuthn). Contrato: /auth/passkeys/*.
import apiClient from './client';
import type { LoginResponse } from './types';

export interface Passkey {
  id: string;
  name: string | null;
  created_at: string;
  last_used_at: string | null;
}

/** `options` segue o JSON padrão do WebAuthn (base64url), pronto para o `@simplewebauthn/browser`. */
export interface PasskeyCeremony {
  challenge_id: string;
  options: any;
}

export const getRegistrationOptions = async (): Promise<PasskeyCeremony> => {
  const response = await apiClient.post<PasskeyCeremony>('/auth/passkeys/registration/options');
  return response.data;
};

export const verifyRegistration = async (payload: {
  challenge_id: string;
  credential: unknown;
  name: string | null;
}): Promise<Passkey> => {
  const response = await apiClient.post<Passkey>('/auth/passkeys/registration/verify', payload);
  return response.data;
};

export const listPasskeys = async (): Promise<Passkey[]> => {
  const response = await apiClient.get<{ items?: Passkey[] }>('/auth/passkeys');
  return response.data?.items ?? [];
};

export const deletePasskey = async (id: string): Promise<void> => {
  await apiClient.delete(`/auth/passkeys/${encodeURIComponent(id)}`);
};

// Os dois pedidos de login são públicos: um 401 aqui é "não deu para entrar", nunca "sessão expirada".
export const getLoginOptions = async (): Promise<PasskeyCeremony> => {
  const response = await apiClient.post<PasskeyCeremony>('/auth/passkeys/login/options', {}, { skipAuthExpired: true });
  return response.data;
};

/** Mesmo corpo do `POST /auth/login`: guarda o token como o login por senha. */
export const verifyLogin = async (payload: { challenge_id: string; credential: unknown }): Promise<LoginResponse> => {
  const response = await apiClient.post<LoginResponse>('/auth/passkeys/login/verify', payload, { skipAuthExpired: true });
  if (response.data.token) {
    localStorage.setItem('auth_token', response.data.token);
  }
  return response.data;
};
