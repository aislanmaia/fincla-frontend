/**
 * Catálogo dos apps de IA e funções puras da seção "Apps de IA" (conector MCP).
 * Sem React: tudo aqui é testável em node.
 */

import chatgptLogo from "./logos/chatgpt.svg";
import claudeLogo from "./logos/claude.svg";
import geminiLogo from "./logos/gemini.svg";
import grokLogo from "./logos/grok.svg";
import museLogo from "./logos/muse.png";

/** Origem da API (sem `/v1`) + `/mcp`: em dev vira http://localhost:5000/mcp, em produção https://api.fincla.com/mcp. */
export function buildMcpUrl(apiBase = import.meta.env?.VITE_API_BASE_URL) {
  const base = apiBase || "http://localhost:5000";
  try {
    return `${new URL(base).origin}/mcp`;
  } catch {
    return `${String(base).replace(/\/+$/, "")}/mcp`;
  }
}

/** Deep link NÃO documentado do Claude; por isso o guia mostra sempre o endereço e o passo a passo manual. */
export function claudeDeepLink(mcpUrl) {
  return `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Fincla&connectorUrl=${encodeURIComponent(mcpUrl)}`;
}

export const claudeCodeCommand = (mcpUrl) => `claude mcp add --transport http fincla ${mcpUrl}`;

/**
 * `mode`: "guide" abre o passo a passo; "soon" fica apagado e não abre nada; "key" é o teste interno
 * (só aparece com `personal_keys_allowed`). `aliases`: nomes de app (minúsculos) que contam como conectado.
 * `logo`: logo oficial do app (os apps não mandam ícone pela conexão); sem logo, o glifo.
 */
export const AI_APPS = Object.freeze([
  { id: "claude", name: "Claude", hint: "Web, computador e celular", glyph: "C", logo: claudeLogo, mode: "guide", aliases: ["claude", "claude.ai"] },
  { id: "claude-code", name: "Claude Code", hint: "Pelo terminal", glyph: ">_", mono: true, mode: "guide", aliases: ["claude code"] },
  // Muse e Gemini só aparecem se `GET /v1/connector/apps` trouxer a chave deles (client_id e open_url vêm de lá).
  { id: "muse", name: "Muse", hint: "Assistente de IA da Meta", glyph: "M", logo: museLogo, mode: "guide", aliases: ["muse"], requires: "muse" },
  // "google": conexões feitas antes do Fincla reconhecer o Gemini chegaram com o nome do registro dele.
  { id: "gemini", name: "Gemini", hint: "Assistente de IA do Google", glyph: "G", logo: geminiLogo, mode: "guide", aliases: ["gemini", "google"], requires: "gemini" },
  { id: "chatgpt", name: "ChatGPT", hint: "Em breve", glyph: "G", logo: chatgptLogo, mode: "soon", aliases: ["chatgpt"] },
  { id: "grok", name: "Grok", hint: "Em breve", glyph: "X", logo: grokLogo, mode: "soon", aliases: ["grok"] },
  { id: "other", name: "Outro app", hint: "Qualquer app que aceite conector por endereço", glyph: "+", mode: "guide", aliases: [] },
  { id: "personal-key", name: "Chave pessoal", hint: "Só teste interno", glyph: "key", mono: true, mode: "key", aliases: [] },
]);

const norm = (s) => String(s ?? "").trim().toLowerCase();

/** Concessões que pertencem a um app do catálogo. "Outro app" fica com as OAuth que nenhum outro app reconhece. */
export function grantsForApp(app, grants) {
  if (app.mode === "soon") return [];
  if (app.mode === "key") return grants.filter((g) => g.kind === "personal_key");
  const named = (g) => AI_APPS.some((a) => a.mode === "guide" && a.aliases.includes(norm(g.app_name)));
  if (app.id === "other") return grants.filter((g) => g.kind === "oauth" && !named(g));
  return grants.filter((g) => g.kind === "oauth" && app.aliases.includes(norm(g.app_name)));
}

/**
 * Apps visíveis, conectados primeiro (mantém a ordem do catálogo dentro de cada grupo).
 * `personalKeysAllowed` falso esconde a chave pessoal.
 */
export function buildTiles(grants, personalKeysAllowed, catalog = AI_APPS, orderFirstIds = null, remoteKeys = null) {
  const tiles = catalog
    .filter((a) => a.mode !== "key" || personalKeysAllowed)
    .filter((a) => !a.requires || remoteKeys?.has(a.requires))
    .map((app, order) => ({ app, order, grants: grantsForApp(app, grants) }))
    .map((t) => ({ ...t, connected: t.grants.length > 0 }));
  // `orderFirstIds`: ordem "conectados primeiro" congelada (a grade não se mexe com o usuário no meio de uma ação).
  const first = (t) => (orderFirstIds ? orderFirstIds.has(t.app.id) : t.connected);
  return tiles.sort((a, b) => Number(first(b)) - Number(first(a)) || a.order - b.order);
}

/** A partir de 9 apps a grade mostra só 2 linhas e o resto fica atrás de "Ver todos os apps (N)". */
export const COLLAPSE_FROM = 9;
export const ROWS_WHEN_COLLAPSED = 2;

export const columnsFor = (isMobile) => (isMobile ? 2 : 4);

export function visibleCount(total, isMobile, expanded) {
  if (expanded || total < COLLAPSE_FROM) return total;
  return Math.min(total, columnsFor(isMobile) * ROWS_WHEN_COLLAPSED);
}

/** Posição (no array visível) do último item da linha do app selecionado: o guia entra logo depois dele. */
export function guideInsertAfter(selectedIndex, visibleLength, columns) {
  if (selectedIndex < 0) return -1;
  return Math.min((Math.floor(selectedIndex / columns) + 1) * columns, visibleLength) - 1;
}

/** Datas da API vêm em UTC sem fuso: sem o "Z" o JS leria como horário local. */
export function parseApiDate(iso) {
  if (!iso) return null;
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/.test(iso);
  const d = new Date(hasZone ? iso : `${iso}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

const hhmm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "Hoje 14:32", "Ontem 21:05" ou "dd/mm HH:mm", no fuso de quem olha. Sem uso: "nunca usado". */
export function formatLastUse(iso, now = new Date()) {
  const d = parseApiDate(iso);
  if (!d) return "nunca usado";
  if (sameDay(d, now)) return `Hoje ${hhmm(d)}`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sameDay(d, yesterday)) return `Ontem ${hhmm(d)}`;
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")} ${hhmm(d)}`;
}

/** "Finanças pessoais" | "Casa e Viagem" | "3 organizações"; com carteira: "Carteira de clientes" ou "<orgs> + carteira de clientes". */
export function orgSummary(orgs, portfolioScope = false) {
  const names = !orgs?.length ? null : orgs.length === 1 ? orgs[0].name : orgs.length === 2 ? `${orgs[0].name} e ${orgs[1].name}` : `${orgs.length} organizações`;
  if (portfolioScope) return names ? `${names} + carteira de clientes` : "Carteira de clientes";
  return names ?? "Sem organização";
}

/** Orgs de uma conexão, já com a carteira. */
export const grantOrgs = (g) => orgSummary(g.organizations, g.portfolio_scope);

/** Dia da conexão ("dd/mm"), no fuso de quem olha; vazio se a data não vier. */
export function connectedOn(g) {
  const d = parseApiDate(g.consented_at ?? g.created_at);
  return d ? `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}` : "";
}

/** Ids de conexões cujo nome se repete na lista: elas precisam de "conectado em dd/mm" para se distinguirem. */
export function duplicateNameIds(grants) {
  const count = new Map();
  grants.forEach((g) => count.set(g.app_name, (count.get(g.app_name) ?? 0) + 1));
  return new Set(grants.filter((g) => count.get(g.app_name) > 1).map((g) => g.id));
}

/** "Escritas recentes" só faz sentido onde há (ou já houve) escrita: ligada, consentida, ou conexão revogada. */
export const hasWriteHistory = (g) => Boolean(g.write_enabled || g.can_enable_write || g.status === "revoked");

/** "Só ver" ou "Ver e editar" (com `fincla.write` nos escopos); o texto fica fora do código das telas. */
export function permissionLabel(scopes) {
  return scopes?.includes("fincla.write") ? "Ver e editar" : "Só ver";
}
