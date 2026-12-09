/**
 * Sinal de "há usuário logado" entre o `useSession` e o PWA (`startPwa`). É estado de módulo, não só evento:
 * no início a frio o login pode terminar ANTES de o chunk do PWA carregar, e o evento teria passado em branco.
 */
let ready = false;
let userId = null;

export function markSessionReady(id) {
  ready = true;
  userId = id ?? null;
}

/** Avisa quem precisa largar o que é da sessão que acabou (ex.: o convite de passkey). */
export const SESSION_ENDED_EVENT = "fincla:session-ended";

export function markSessionEnded() {
  ready = false;
  userId = null;
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(SESSION_ENDED_EVENT));
}

export const isSessionReady = () => ready;
export const getSessionUserId = () => userId;
