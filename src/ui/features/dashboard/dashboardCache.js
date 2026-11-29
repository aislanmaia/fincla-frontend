/**
 * Cache em memória (stale-while-revalidate) da Visão Geral: ao voltar à tela os últimos dados
 * aparecem na hora e são atualizados em silêncio. Sem storage; some ao recarregar a página.
 * Dados de outra organização nunca aparecem: trocar de organização zera tudo.
 */
const data = new Map();
const signals = new Map();
let cachedOrg = null;
let currency = null;

function scope(orgId) {
  if (cachedOrg !== orgId) {
    data.clear();
    signals.clear();
    currency = null;
    cachedOrg = orgId;
  }
}

export const dashboardDataKey = (orgId, start, end) => `${orgId}|${start}|${end}`;
export const signalsKey = (orgId, today) => `${orgId}|${today}`;

export function readDashboardCache(orgId, start, end) {
  if (!orgId) return null;
  scope(orgId);
  return data.get(dashboardDataKey(orgId, start, end)) ?? null;
}
export function writeDashboardCache(orgId, start, end, snapshot) {
  if (!orgId) return;
  scope(orgId);
  data.set(dashboardDataKey(orgId, start, end), snapshot);
}
export function readSignalsCache(orgId, today) {
  if (!orgId) return null;
  scope(orgId);
  return signals.get(signalsKey(orgId, today)) ?? null;
}
export function writeSignalsCache(orgId, today, snapshot) {
  if (!orgId) return;
  scope(orgId);
  signals.set(signalsKey(orgId, today), snapshot);
}
/** Moeda base já conhecida da organização: sem ela toda quantia seria esqueleto ao voltar à tela. */
export function readCachedBaseCurrency(orgId) {
  if (!orgId) return null;
  scope(orgId);
  return currency;
}
export function writeCachedBaseCurrency(orgId, code) {
  if (!orgId || !code) return;
  scope(orgId);
  currency = code;
}
export function clearDashboardCache() {
  currency = null;
  data.clear();
  signals.clear();
  cachedOrg = null;
}
