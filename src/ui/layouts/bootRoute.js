/**
 * A casca da Visão Geral (sidebar + barra global + esqueleto) no lugar de "Carregando sua sessão".
 * É uma aposta feita antes de a API responder: só vale quando da última vez este navegador de fato mostrou a Visão Geral
 * (`lastHome`, gravado só pelo app já carregado, nunca durante o onboarding). Nunca sem token, nem em outra rota.
 */
export function shouldShowBootShell({ pathname, hasToken, lastHome }) {
  if (!hasToken || lastHome !== "dashboard") return false;
  return pathname === "/" || pathname === "/dashboard" || pathname.startsWith("/dashboard/");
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
