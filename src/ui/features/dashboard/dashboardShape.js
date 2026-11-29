/**
 * "Formato guardado": quantas linhas cada seção teve na última visita desta organização,
 * para o esqueleto reservar o mesmo espaço e nada se mover quando o dado chega.
 * Só leitura/escrita em localStorage, sempre dentro de try/catch (sem storage, vale o padrão).
 */
export const DEFAULT_SHAPE = Object.freeze({
  accounts: 1,
  alertLines: 2,
  whereRows: 5,
  recentRows: 5,
  upcomingRows: 2,
  hasStatement: false,
});

const keyFor = (orgId) => `fincla:vg-shape:${orgId}`;

export function readShape(orgId) {
  if (!orgId) return { ...DEFAULT_SHAPE };
  try {
    const raw = window.localStorage.getItem(keyFor(orgId));
    if (!raw) return { ...DEFAULT_SHAPE };
    const parsed = JSON.parse(raw);
    const out = { ...DEFAULT_SHAPE };
    for (const k of Object.keys(DEFAULT_SHAPE)) {
      if (typeof DEFAULT_SHAPE[k] === "boolean") {
        if (typeof parsed?.[k] === "boolean") out[k] = parsed[k];
      } else if (Number.isInteger(parsed?.[k]) && parsed[k] >= 0 && parsed[k] <= 50) {
        out[k] = parsed[k];
      }
    }
    return out;
  } catch {
    return { ...DEFAULT_SHAPE };
  }
}

/** Grava só as chaves informadas, sobre o que já estava guardado. */
export function writeShape(orgId, patch) {
  if (!orgId) return;
  try {
    const next = { ...readShape(orgId), ...patch };
    window.localStorage.setItem(keyFor(orgId), JSON.stringify(next));
  } catch {
    /* sem storage: vale o padrão na próxima visita */
  }
}

// ── Altura final de cada seção ────────────────────────────────────────────────────────────────
// Linhas que quebram em duas dependem do texto e não dá para adivinhá-las num esqueleto: a altura
// que a seção teve na última visita (nesta largura de tela) vira o `minHeight` do esqueleto.
const heightKey = (orgId) => `fincla:vg-h:${orgId}`;
/** Largura da tela arredondada a 10 px: outra largura, outras quebras de linha, outra altura. */
export const widthBucket = () => (typeof window === "undefined" ? 0 : Math.round(window.innerWidth / 10) * 10);

export function readHeight(orgId, key) {
  if (!orgId) return 0;
  try {
    const v = JSON.parse(window.localStorage.getItem(heightKey(orgId)) || "{}")?.[key];
    return Number.isFinite(v) && v > 0 && v < 5000 ? v : 0;
  } catch {
    return 0;
  }
}

export function writeHeight(orgId, key, px) {
  if (!orgId || !(px >= 0)) return;
  try {
    const all = JSON.parse(window.localStorage.getItem(heightKey(orgId)) || "{}") || {};
    if (all[key] === px) return;
    window.localStorage.setItem(heightKey(orgId), JSON.stringify({ ...all, [key]: px }));
  } catch {
    /* sem storage: o esqueleto fica com a medida natural */
  }
}
