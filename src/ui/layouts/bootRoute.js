/**
 * A casca da Visão Geral (sidebar + barra global + esqueleto) no lugar de "Carregando sua sessão".
 * Vale para `/dashboard` e para `/` quando ela levou à Visão Geral na última vez; nunca sem token, nem em outra rota.
 */
export function shouldShowBootShell({ pathname, hasToken, lastHome }) {
  if (!hasToken) return false;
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
