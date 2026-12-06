/**
 * Catálogo dos apps de IA e funções puras da seção "Apps de IA" (conector MCP).
 * Sem React: tudo aqui é testável em node.
 */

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
 */
export const AI_APPS = Object.freeze([
  { id: "claude", name: "Claude", hint: "Web, computador e celular", glyph: "C", mode: "guide", aliases: ["claude", "claude.ai"] },
  { id: "claude-code", name: "Claude Code", hint: "Pelo terminal", glyph: ">_", mono: true, mode: "guide", aliases: ["claude code"] },
  { id: "chatgpt", name: "ChatGPT", hint: "Em breve", glyph: "G", mode: "soon", aliases: ["chatgpt"] },
  { id: "grok", name: "Grok", hint: "Em breve", glyph: "X", mode: "soon", aliases: ["grok"] },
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
export function buildTiles(grants, personalKeysAllowed, catalog = AI_APPS) {
  const tiles = catalog
    .filter((a) => a.mode !== "key" || personalKeysAllowed)
    .map((app, order) => ({ app, order, grants: grantsForApp(app, grants) }))
    .map((t) => ({ ...t, connected: t.grants.length > 0 }));
  return tiles.sort((a, b) => Number(b.connected) - Number(a.connected) || a.order - b.order);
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

/** "agora", "há 5 min", "há 3 h", "ontem", "há 4 dias", ou a data. Nunca usado: "nunca usado". */
export function relativeLastUse(iso, now = new Date()) {
  const d = parseApiDate(iso);
  if (!d) return "nunca usado";
  const diffMin = Math.floor((now.getTime() - d.getTime()) / 60000);
  if (diffMin < 2) return "agora";
  if (diffMin < 60) return `há ${diffMin} min`;
  const hours = Math.floor(diffMin / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "ontem";
  if (days < 30) return `há ${days} dias`;
  return d.toLocaleDateString("pt-BR");
}

/** "Finanças pessoais" | "Casa e mais 1" | "2 organizações" quando não cabe. */
export function orgSummary(orgs) {
  if (!orgs?.length) return "Sem organização";
  if (orgs.length === 1) return orgs[0].name;
  if (orgs.length === 2) return `${orgs[0].name} e ${orgs[1].name}`;
  return `${orgs.length} organizações`;
}

/** Hoje só existe leitura; a lista de permissões vem da API e o texto fica fora do código das telas. */
export function permissionLabel(scopes) {
  return scopes?.some((s) => s !== "fincla.read") ? "Ver e alterar" : "Só ver";
}
