// api/oauthConsent.ts
import axios from 'axios';
import apiClient from './client';
import type {
  OAuthConsent,
  OAuthConsentDecisionRequest,
  OAuthConsentDecisionResponse,
  OAuthConsentErrorCode,
} from './types';

const CONSENT_CODES: readonly OAuthConsentErrorCode[] = [
  'consent_request_not_found',
  'consent_request_expired',
  'consent_request_already_decided',
  'consent_no_eligible_organization',
  'consent_scope_not_allowed',
];

/** Dados do pedido de conexão (app, domínio de retorno, organizações elegíveis). */
export const getOAuthConsent = async (req: string): Promise<OAuthConsent> => {
  const response = await apiClient.get<OAuthConsent>(
    `/oauth/consent/${encodeURIComponent(req)}`
  );
  return response.data;
};

/**
 * Permite ou nega o pedido. A resposta traz `redirect_url`, montada no servidor a
 * partir da URI registrada: o frontend só navega até ela, sem alterar.
 */
export const decideOAuthConsent = async (
  data: OAuthConsentDecisionRequest
): Promise<OAuthConsentDecisionResponse> => {
  const response = await apiClient.post<OAuthConsentDecisionResponse>('/oauth/consent', data);
  return response.data;
};

/** `code` estável do consentimento (`detail.code`), ou `undefined` para qualquer outra falha. */
export const oauthConsentErrorCode = (error: unknown): OAuthConsentErrorCode | undefined => {
  if (!axios.isAxiosError(error)) return undefined;
  const detail = (error.response?.data as { detail?: unknown } | undefined)?.detail;
  const code = typeof detail === 'object' && detail !== null ? (detail as { code?: unknown }).code : undefined;
  return CONSENT_CODES.find((known) => known === code);
};
