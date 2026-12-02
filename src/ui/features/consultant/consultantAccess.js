import { firstPathSegment, isAuthRouteSegment } from "../../routing/appSegments.js";
import { useEntitlement } from "../entitlements/useEntitlement.js";

export const CONSULTANT_SEGMENT = "consultant";
/**
 * Feature que libera as CAPACIDADES do consultor (endpoints agregados). Continua
 * exportada porque é o que o backend exige em `/v1/consultant/*`, mas **não é
 * mais o que decide a área** — ver `hasConsultantArea`.
 */
export const CONSULTANT_FEATURE = "multi_org_dashboard";

/**
 * O usuário É consultor? Vem do backend (`is_consultant` em `/me` e no login),
 * onde a resposta sai da CARTEIRA (memberships `role="consultant"`), com os
 * planos de consultor PAGOS como fallback para quem acabou de assinar e ainda
 * não tem cliente.
 *
 * **Por que não a feature.** Este gate usava `multi_org_dashboard`, e o plano
 * `beta` a concede — então todo usuário beta era mandado para o painel do
 * consultor no login, inclusive quem nunca assessorou ninguém. Aconteceu em
 * produção com a conta pessoal do Owner.
 *
 * Plano e papel são eixos independentes: `beta` significa "tudo liberado do que
 * você for" — para um cliente, tudo de cliente. Ele nunca deveria TORNAR alguém
 * consultor. Quem decide é o backend, que é quem enxerga a carteira; o frontend
 * só lê a resposta.
 */
function isConsultant(user) {
  // Backend ANTIGO (campo ausente): cai para a feature, que é o comportamento
  // de hoje em produção. Sem este fallback, um frontend que chegue antes do
  // backend — ou um rollback do backend com o bundle novo em cache — tranca
  // TODO consultor fora do painel. Trocaríamos "beta demais" por "ninguém",
  // que é pior: quebra quem paga.
  //
  // É transitório e deve sair assim que o backend novo estiver em produção;
  // enquanto existir, um cliente beta continua entrando por este ramo. Por isso
  // a preferência é sempre pelo campo, e só a AUSÊNCIA dele cai no fallback —
  // um `false` explícito é resposta, não silêncio.
  if (typeof user?.is_consultant === "boolean") return user.is_consultant;
  return useEntitlement(CONSULTANT_FEATURE, user);
}

/**
 * Decisão de acesso à área `/consultant` (pura/testável). Assume usuário já autenticado.
 * - `"passthrough"` — não é a área do consultor → segue o fluxo normal do app.
 * - `"allow"` — área do consultor e o usuário tem a capacidade → renderiza o shell do consultor.
 * - `"redirect"` — área do consultor mas o usuário NÃO tem a capacidade → mandar para "/".
 */
export function consultantAreaDecision(pathname, user) {
  if (firstPathSegment(pathname) !== CONSULTANT_SEGMENT) return "passthrough";
  return hasConsultantArea(user) ? "allow" : "redirect";
}

/**
 * `hasConsultantArea(user)` — o usuário tem a área do consultor disponível?
 * (assinatura ativa + feature `multi_org_dashboard`). Usado para rotear o login
 * direto para `/consultant` e para exibir o switcher "Consultor ⇄ Minha conta".
 */
export function hasConsultantArea(user) {
  // As DUAS condições: ser consultor E ter a assinatura ativa liberando as
  // capacidades. Só a primeira deixaria um consultor com pagamento vencido
  // entrar num painel cujos endpoints devolvem 403 — tela cheia de erro em vez
  // do aviso de cobrança.
  return isConsultant(user) && useEntitlement(CONSULTANT_FEATURE, user);
}

/**
 * O consultor pode ficar nesta tela do app pessoal ("Minha conta")?
 *
 * - `"stay"` — segue o fluxo normal.
 * - `"leave"` — é consultor, não tem conta pessoal (nenhuma org fora da
 *   carteira; ver `personalOrganizations`) e abriu uma tela do app pessoal por
 *   link, favorito ou digitando a URL: manda para `/consultant`. Sem isto, a tela
 *   abriria sem organização ativa.
 *
 * A assinatura (`/profile/billing` e o retorno do checkout em
 * `/profile/billing/return`) fica de fora: ela é da CONTA, não de uma
 * organização, e o consultor gerencia a dele por ali.
 *
 * Com um cliente em exibição (`viewingClient`) as telas pessoais são as DELE:
 * o consultor sem conta pessoal fica.
 */
export function personalAreaDecision(pathname, user, hasPersonalArea, viewingClient = false) {
  if (viewingClient || hasPersonalArea || !hasConsultantArea(user)) return "stay";
  if (!isAuthRouteSegment(firstPathSegment(pathname))) return "stay";
  if (/^\/profile\/billing(\/|$)/.test(String(pathname))) return "stay";
  return "leave";
}
