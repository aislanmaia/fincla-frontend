/**
 * "Formato guardado": quantas linhas cada seção teve na última visita desta organização,
 * para o esqueleto reservar o mesmo espaço e nada se mover quando o dado chega.
 * Só leitura/escrita em localStorage, sempre dentro de try/catch (sem storage, vale o padrão).
 */
import { viewedClientStore } from "../clientView/viewedClientStore.js";

export const DEFAULT_SHAPE = Object.freeze({
  accounts: 1,
  alertLines: 3,
  /** Celular: a conta comum tem 3 a 4 linhas (medido a 390 px: 53 px com 2 linhas de texto, 37 px com 1). */
  alertLinesMobile: 4,
  whereRows: 5,
  recentRows: 4,
  upcomingRows: 2,
  /** Faturas dos cartões (0 = a pessoa não tem: nada é reservado). */
  invoiceRows: 0,
  hasStatement: true,
  /** No celular o botão de ação do estado entra no fim do card (44 px + vão). */
  hasAction: true,
  /** Computador: a linha "O período começou com saldo de …" do card principal (vem de outra leitura, depois do resto). */
  hasOpening: false,
  // A linha "Projeção após pagar o cartão" existiu na última visita: o espaço dela fica reservado enquanto as faturas carregam.
  hasProjection: false,
  /** O bloco "Primeiros passos" estava na tela na última visita (a altura dele vem de `readHeight`, chave `first-steps:largura`). */
  hasFirstSteps: false,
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
// Chave `nome:largura`. Por organização guardam-se só as 5 últimas larguras; o JSON é lido uma vez e
// fica em memória (escrever grava junto no storage).
const heightKey = (orgId) => `fincla:vg-h:${orgId}`;
const MAX_WIDTHS = 5;
/** Largura da tela arredondada a 10 px: outra largura, outras quebras de linha, outra altura. */
export const widthBucket = () => (typeof window === "undefined" ? 0 : Math.round(window.innerWidth / 10) * 10);

/** orgId -> { w: [larguras, a mais recente primeiro], h: { "nome:largura": px } } */
const heightsMemory = new Map();

function loadHeights(orgId) {
  let m = heightsMemory.get(orgId);
  if (m) return m;
  m = { w: [], h: {} };
  try {
    const raw = JSON.parse(window.localStorage.getItem(heightKey(orgId)) || "null");
    if (raw && typeof raw === "object" && raw.h && typeof raw.h === "object") {
      m = { w: Array.isArray(raw.w) ? raw.w.filter(Number.isFinite).slice(0, MAX_WIDTHS) : [], h: raw.h };
    }
  } catch {
    /* sem storage: começa vazio */
  }
  heightsMemory.set(orgId, m);
  return m;
}

export function readHeight(orgId, key) {
  if (!orgId) return 0;
  const v = loadHeights(orgId).h[key];
  return Number.isFinite(v) && v > 0 && v < 5000 ? v : 0;
}

export function writeHeight(orgId, key, px) {
  if (!orgId || !(px >= 0)) return;
  const m = loadHeights(orgId);
  if (m.h[key] === px) return;
  m.h[key] = px;
  const width = Number(String(key).split(":").pop());
  if (Number.isFinite(width)) {
    m.w = [width, ...m.w.filter((x) => x !== width)];
    for (const old of m.w.slice(MAX_WIDTHS)) {
      for (const k of Object.keys(m.h)) if (Number(k.split(":").pop()) === old) delete m.h[k];
    }
    m.w = m.w.slice(0, MAX_WIDTHS);
  }
  try {
    window.localStorage.setItem(heightKey(orgId), JSON.stringify(m));
  } catch {
    /* sem storage: o esqueleto fica com a medida natural */
  }
}

/** Saiu da conta de um cliente: o formato e as alturas guardados DELA vão embora. */
export function forgetShape(orgId) {
  if (!orgId) return;
  heightsMemory.delete(orgId);
  try {
    window.localStorage.removeItem(keyFor(orgId));
    window.localStorage.removeItem(heightKey(orgId));
  } catch {
    /* sem storage */
  }
}

/** Logout: esquece formato e alturas de todas as organizações (memória e storage). */
export function clearShapeStorage() {
  heightsMemory.clear();
  try {
    const keys = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && (k.startsWith("fincla:vg-h:") || k.startsWith("fincla:vg-shape:"))) keys.push(k);
    }
    for (const k of keys) window.localStorage.removeItem(k);
  } catch {
    /* sem storage */
  }
}

/**
 * A organização de quem é o formato do esqueleto enquanto a sessão (ou o cliente) carrega: a do cliente em exibição
 * nesta aba; sem cliente, a da última visita (`fincla_active_org_id`).
 */
export function readStoredActiveOrg() {
  const viewed = viewedClientStore.read();
  if (viewed) return viewed.organizationId;
  try {
    return window.localStorage.getItem("fincla_active_org_id");
  } catch {
    return null;
  }
}
