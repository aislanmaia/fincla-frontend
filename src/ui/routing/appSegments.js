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
  // Lista de dívidas e modais de cadastro (/debts ↔ /debts/new/{quick|complete}):
  // mantém o shell/scroll montado sem piscar nem refazer animação da lista atrás no computador.
  if (p === "/debts" || /^\/debts\/new\/(?:quick|complete)$/.test(p)) {
    return "/debts";
  }
  // Dentro de um cartão (Faturas, Extrato, Compromissos): as três abas são rotas, mas a moldura fica montada ao
  // trocar de aba ou de fatura, senão cada troca refaria a carga e perderia o cache. Outro cartão remonta.
  const cardTab = /^(\/cards\/[^/]+)(?:\/invoices\/\d+\/\d+|\/transactions|\/commitments)$/.exec(p);
  if (cardTab) return cardTab[1];
  return p;
}

/** Modos do cadastro de dívida (`/debts/new/$mode`). */
export const DEBT_CREATE_MODES = ["quick", "complete"];

/**
 * Id e modo das rotas de Dívidas, lidos do caminho (o `App` repassa às páginas, como a aba de `cardTabFromPathname`):
 * `/debts/{id}` → `{ debtId }`; `/debts/new/{quick|complete}` → `{ mode }`; o resto → nulos (`new` nunca é id).
 */
export function debtRouteParams(pathname) {
  const [seg, id, mode, ...rest] = String(pathname ?? "").split("/").filter(Boolean);
  const none = { debtId: null, mode: null };
  // O roteador não diferencia maiúsculas em caminhos fixos; o id da dívida mantém as suas.
  if (seg?.toLowerCase() !== "debts" || !id) return none;
  if (id.toLowerCase() === "new") {
    const lowerMode = mode?.toLowerCase();
    return rest.length === 0 && DEBT_CREATE_MODES.includes(lowerMode) ? { debtId: null, mode: lowerMode } : none;
  }
  return mode === undefined ? { debtId: decodeURIComponent(id), mode: null } : none;
}
