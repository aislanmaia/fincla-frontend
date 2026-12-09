const TYPES = { js: /javascript|ecmascript/i, css: /^text\/css/i, woff: /^(font\/|application\/(x-)?font)/i, woff2: /^(font\/|application\/(x-)?font)/i };

/**
 * Só cacheia o que é de fato o asset: status 200 e content-type coerente com a extensão. Em produção um
 * `/assets/x.js` inexistente responde 200 text/html (fallback do SPA) — cachear isso envenenaria o cache.
 */
export function isCacheableAssetResponse(response, pathname) {
  if (!response || response.status !== 200) return false;
  const ext = /\.([a-z0-9]+)$/i.exec(pathname)?.[1]?.toLowerCase();
  const expected = ext && TYPES[ext];
  if (!expected) return false;
  return expected.test(response.headers.get("content-type") ?? "");
}
