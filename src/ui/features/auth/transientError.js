import axios from "axios";

/**
 * Falha de bootstrap que NÃO prova sessão inválida: sem resposta (rede, timeout),
 * 5xx, 408 ou 429. 401/403 e demais 4xx continuam encerrando a sessão.
 */
export function isTransientBootstrapError(error) {
  if (!axios.isAxiosError(error)) return false;
  if (!error.response) return true;
  const status = error.response.status;
  return status >= 500 || status === 408 || status === 429;
}
