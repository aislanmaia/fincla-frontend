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
