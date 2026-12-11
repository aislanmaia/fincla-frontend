import { isAuthRouteSegment } from "./appSegments.js";
import { isProfileSettingsTabSlug } from "./profileSettingsTabs.js";
import { isTransactionEditPathId } from "./transactionPathId.js";
import { isValidPublicCardId } from "./invoiceRoute.js";
import { isPlanningArea } from "../features/planning/planningAreas.js";

const STORAGE_KEY = "fincla_post_login_return";
const MAX_FULL_LEN = 2048;

/**
 * Caminhos internos que um utilizador autenticado pode abrir na SPA.
 * Evita open-redirect (ex.: `//evil.com`) e grava só rotas conhecidas.
 */
export function isReturnableFinclaPathname(pathname) {
  if (typeof pathname !== "string" || pathname === "" || pathname === "/") {
    return false;
  }
  const segs = pathname.split("/").filter(Boolean);
  if (segs.length === 0) return false;
  const [a, b] = segs;
  if (a === "profile") {
    if (segs.length === 1) return true;
    if (segs.length === 2) return isProfileSettingsTabSlug(b);
    return false;
  }
  if (segs.length === 2 && a === "transactions") {
    return isTransactionEditPathId(b);
  }
  if (segs.length === 2 && a === "oauth") return b === "consent";
  if (a === "planning" && segs.length === 2) return isPlanningArea(b);
  if (a === "cards" && segs.length > 2) return isReturnableCardPath(segs);
  if (a === "accounts" && segs.length > 2) return isReconcilePath(segs.slice(2));
  if (a === "consultant") return isReturnableConsultantPath(segs);
  if (segs.length !== 1) return false;
  return isAuthRouteSegment(a) && a !== "profile";
}

// Links shared from outside the app (chat assistants, WhatsApp) usually point
// deep inside it; these mirror the nested routes in finclaRouter.jsx.
function isReturnableCardPath(segs) {
  if (!isValidPublicCardId(segs[1])) return false;
  const rest = segs.slice(2);
  if (rest[0] === "invoices") return rest.length === 3 && /^\d{4}$/.test(rest[1]) && /^\d{1,2}$/.test(rest[2]);
  if (rest[0] === "reconcile") return isReconcilePath(rest);
  return rest.length === 1 && (rest[0] === "transactions" || rest[0] === "commitments");
}

/** `reconcile`, `reconcile/:importId` or `reconcile/:importId/undo`. */
function isReconcilePath(rest) {
  if (rest[0] !== "reconcile") return false;
  if (rest.length <= 2) return true;
  return rest.length === 3 && rest[2] === "undo";
}

const CONSULTANT_AREAS = ["clients", "insights", "copiloto", "profile", "category-templates"];

function isReturnableConsultantPath(segs) {
  if (segs.length === 1) return true;
  if (segs.length === 2) return CONSULTANT_AREAS.includes(segs[1]);
  return segs.length === 3 && segs[1] === "clients";
}

function isSafePathname(pathname) {
  if (!pathname.startsWith("/") || pathname.startsWith("//")) return false;
  const parts = pathname.split("/").filter(Boolean);
  for (const p of parts) {
    if (p === "." || p === "..") return false;
    if (!/^[a-z0-9_-]+$/i.test(p)) return false;
  }
  return true;
}

function isSafeSearchStr(searchStr) {
  if (searchStr == null || searchStr === "") return true;
  if (typeof searchStr !== "string") return false;
  if (!searchStr.startsWith("?")) return false;
  if (searchStr.length > 1024) return false;
  // Apóstrofo é legítimo (encodeURIComponent não o escapa: "D'água"); só < > " ficam de fora.
  if (/[<>"]/.test(searchStr)) return false;
  return true;
}

function buildRelativeHref(pathname, searchStr) {
  const q = searchStr == null || searchStr === "" ? "" : searchStr;
  return `${pathname}${q}`;
}

/**
 * @param {{ pathname: string; searchStr?: string }} location
 */
export function capturePostLoginRedirectFromLocation(location) {
  try {
    const pathname = location?.pathname;
    const searchStr = location?.searchStr ?? "";
    if (!isSafePathname(pathname) || !isSafeSearchStr(searchStr)) return;
    if (!isReturnableFinclaPathname(pathname)) return;
    const href = buildRelativeHref(pathname, searchStr);
    if (href.length > MAX_FULL_LEN) return;
    sessionStorage.setItem(STORAGE_KEY, href);
  } catch {
    /* sessionStorage indisponível */
  }
}

/**
 * Fallback quando o router ainda expõe o URL pedido (ex.: rota sem `beforeLoad` de sessão).
 */
export function capturePostLoginRedirectFromPathnameAndSearchStr(pathname, searchStr) {
  capturePostLoginRedirectFromLocation({ pathname, searchStr });
}

export function clearPostLoginRedirect() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Lê e remove o destino pós-login. Devolve argumentos para `navigate()` do TanStack Router.
 * @returns {{ href: string; replace: true } | null}
 */
export function consumePostLoginNavigateArgs() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    if (!raw || typeof raw !== "string") return null;
    if (raw.length > MAX_FULL_LEN) return null;
    // Só caminho relativo à origem: `new URL(raw, base)` ignora a base quando `raw` é absoluta
    // ("https://evil.com/transactions") e normaliza `\` em `/` — recusar antes de parsear.
    if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return null;
    let url;
    try {
      url = new URL(raw, "http://fincla.local");
    } catch {
      return null;
    }
    const pathname = url.pathname;
    const searchStr = url.search || "";
    if (!isSafePathname(pathname) || !isSafeSearchStr(searchStr)) return null;
    if (!isReturnableFinclaPathname(pathname)) return null;
    const href = buildRelativeHref(pathname, searchStr);
    return { href, replace: true };
  } catch {
    return null;
  }
}
