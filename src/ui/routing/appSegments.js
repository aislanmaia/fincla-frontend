/** Segmentos de URL (inglês) para área autenticada — alinhados às rotas do TanStack Router. */
export const AUTH_ROUTE_SEGMENTS = [
  "dashboard",
  "transactions",
  "rhythm",
  "planning",
  "recurring",
  "accounts",
  "cards",
  "debts",
  "reports",
  "profile",
];
// goals/budgets/simulation migraram para o hub Planejamento; suas rotas antigas
// redirecionam para /planning/$area (ver finclaRouter.jsx).

export function firstPathSegment(pathname) {
  const raw = String(pathname ?? "").replace(/^\//, "");
  return raw.split("/").filter(Boolean)[0] ?? "";
}

export function isAuthRouteSegment(seg) {
  return AUTH_ROUTE_SEGMENTS.includes(seg);
}

/**
 * Chave estável para o scroll principal + animação de entrada: evita remount ao mudar
 * só o sufixo na mesma área (ex.: /transactions ↔ /transactions/:id), que causava
 * flicker, re-fetch e perda da suavidade do modal.
 */
export function finclaMainOutletRemountKey(pathname) {
  const p = String(pathname ?? "").replace(/\/$/, "") || "/";
  if (p === "/transactions" || /^\/transactions\/[^/]+$/.test(p)) {
    return "/transactions";
  }
  // Hub de Planejamento: trocar de área (/planning/$area) não deve remontar o hub
  // (evita o "flick" do sub-menu). Mesma estratégia do /transactions.
  if (p === "/planning" || /^\/planning\/[^/]+$/.test(p)) {
    return "/planning";
  }
  // Dentro de um cartão (Faturas, Extrato, Compromissos): as três abas são rotas, mas a moldura fica montada ao
  // trocar de aba ou de fatura, senão cada troca refaria a carga e perderia o cache. Outro cartão remonta.
  const cardTab = /^(\/cards\/[^/]+)(?:\/invoices\/\d+\/\d+|\/transactions|\/commitments)$/.exec(p);
  if (cardTab) return cardTab[1];
  return p;
}
