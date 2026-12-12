/**
 * A casca da Visão Geral (sidebar + barra global + esqueleto) no lugar de "Carregando sua sessão".
 * Vale para `/dashboard` e para `/` quando ela levou à Visão Geral na última vez; nunca sem token, nem em outra rota.
 * E só para quem já concluiu o onboarding (`onboarded`, lembrado do último carregamento): quem ainda vai ao onboarding
 * não pode ver a Visão Geral piscar antes dele.
 */
export function shouldShowBootShell({ pathname, hasToken, lastHome, onboarded }) {
  if (!hasToken || onboarded !== true) return false;
  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) return true;
  return pathname === "/" && lastHome === "dashboard";
}

/** A casca avisa que entrou; o app (que vem em seguida) consome o aviso UMA vez e não repete o fade de entrada. */
let handoff = false;
export function markBootHandoff() {
  handoff = true;
}
export function consumeBootHandoff() {
  const v = handoff;
  handoff = false;
  return v;
}

const ONBOARDED_KEY = "fincla_onboarded";
/** Este navegador já viu a conta concluir o onboarding? (Só uma dica para a casca de carregamento; a verdade vem da API.) */
export function readOnboardedHint() {
  try { return window.localStorage.getItem(ONBOARDED_KEY) === "1"; } catch { return false; }
}
export function writeOnboardedHint(done) {
  try { if (done) window.localStorage.setItem(ONBOARDED_KEY, "1"); else window.localStorage.removeItem(ONBOARDED_KEY); } catch { /* sem armazenamento */ }
}
