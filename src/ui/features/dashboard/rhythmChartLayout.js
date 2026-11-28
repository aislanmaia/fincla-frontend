/**
 * Geometria e posição dos rótulos do gráfico de ritmo (prancha `final/ritmo-de-gastos`).
 * Tudo aqui é função pura em pixels do SVG do gráfico: o componente só desenha o que sai daqui.
 *
 * Regras (itens 15 do quadro `final/decisoes`):
 *  - O ponto mais alto leva o rótulo para cima e o mais baixo para baixo, centralizados no ponto;
 *    com os pontos longe um do outro, os dois ficam acima.
 *  - Nos dias 1 a 4, e nos últimos dias com os pontos próximos, os rótulos vão para a direita do
 *    ponto. Só no caso de fim de período o gráfico reserva margem à direita.
 *  - Pontos colados: a separação parte do meio entre eles.
 *  - Rótulos nunca se sobrepõem nem cobrem o traçado: se a posição ideal bate numa linha, ela
 *    desliza o mínimo necessário (o gasto escolhe primeiro; o previsto cede).
 */

export const DOT_R = 5;
export const SPENT_ARROW = 6;
export const TAG_GAP = 4;
/** Distância vertical (px) a partir da qual os pontos estão "longe": o rótulo de baixo cabe acima. */
export const FAR_PX = 56;
/** Dias do início do período em que os rótulos vão sempre para o lado. */
export const SIDE_START_DAYS = 4;
/** Quantos dias antes do fim ainda contam como "fim do período". */
export const SIDE_END_DAYS = 3;

export const CHART = {
  margin: { top: 30, right: 12, left: 0 },
  yAxisWidth: 44,
  xAxisHeight: 22,
  spentH: 22,
  expectedH: 18,
};

/** Estimativa da caixa do texto (Geist 11px bold no balão, 10px no previsto). */
export function labelSize(kind, text) {
  const chars = String(text).length;
  return kind === "spent"
    ? { w: Math.ceil(chars * 6.2 + 22), h: CHART.spentH }
    : { w: Math.ceil(chars * 5.4 + 18), h: CHART.expectedH };
}

/** Passo "redondo" do eixo (1, 2, 2,5, 5 × 10^n) que dá no máximo ~3 marcas. */
function niceStep(max) {
  const raw = max / 3;
  const pow = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= raw) return m * pow;
  return 10 * pow;
}

export function yAxisTicks(yMax) {
  if (!(yMax > 0)) return [0];
  const step = niceStep(yMax);
  const ticks = [];
  for (let v = 0; v <= yMax + 1e-9; v += step) ticks.push(Math.round(v * 100) / 100);
  return ticks;
}

/** "R$ 0", "2 mil", "2,5 mil", "1,2 mi": o formato do eixo em português. */
export function fmtAxisBR(v, symbol) {
  const n = Number(v);
  if (!Number.isFinite(n) || !symbol) return "";
  if (n === 0) return `${symbol} 0`;
  const dec = (x) => String(Math.round(x * 10) / 10).replace(".", ",");
  if (Math.abs(n) >= 1_000_000) return `${dec(n / 1_000_000)} mi`;
  if (Math.abs(n) >= 1000) return `${dec(n / 1000)} mil`;
  return String(Math.round(n));
}

/* ---------- geometria ---------- */

function segmentHitsRect(a, b, r) {
  const inside = (p) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  if (inside(a) || inside(b)) return true;
  // Liang–Barsky
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const clip = (p, q) => {
    if (p === 0) return q >= 0;
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  return clip(-dx, a.x - r.x) && clip(dx, r.x + r.w - a.x) && clip(-dy, a.y - r.y) && clip(dy, r.y + r.h - a.y);
}

/** O retângulo (inflado em `pad` px, a espessura do traço) toca a polilinha? */
export function rectHitsPolyline(box, points, pad = 0) {
  const r = { x: box.x - pad, y: box.y - pad, w: box.w + 2 * pad, h: box.h + 2 * pad };
  for (let i = 1; i < points.length; i += 1) if (segmentHitsRect(points[i - 1], points[i], r)) return true;
  return false;
}

const overlaps = (a, b, pad) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;

/**
 * Centros verticais (alto, baixo) de dois rótulos laterais. Longe o bastante, cada um fica no
 * seu ponto; colados, a separação mínima parte do meio entre os dois pontos.
 */
export function separateFromMidpoint(yHi, yLo, hHi, hLo) {
  const need = (hHi + hLo) / 2 + TAG_GAP;
  if (yLo - yHi >= need) return [yHi, yLo];
  const mid = (yHi + yLo) / 2;
  return [mid - need / 2, mid + need / 2];
}

/* ---------- plano ---------- */

/**
 * @param {{
 *   width: number, height: number, day: number,
 *   spentSeries: (number|null)[], expectedSeries: (number|null)[], committedSeries?: (number|null)[],
 *   spentText: string, expectedText: string,
 * }} input  séries indexadas por dia-1 (o ponto `i` é o dia `i+1`)
 */
export function planRhythmChart({ width, height, day, spentSeries, expectedSeries, committedSeries = [], spentText, expectedText }) {
  const N = Math.max(spentSeries.length, expectedSeries.length, 2);
  const finite = (v) => typeof v === "number" && Number.isFinite(v);
  const all = [...spentSeries, ...expectedSeries, ...committedSeries].filter(finite);
  const yMax = Math.max(1, ...all);
  const spentV = spentSeries[day - 1];
  const expectedV = expectedSeries[day - 1];

  const sSize = labelSize("spent", spentText);
  const eSize = labelSize("expected", expectedText);

  const top = CHART.margin.top;
  const bottom = height - CHART.xAxisHeight;
  const plotH = bottom - top;
  const left = CHART.margin.left + CHART.yAxisWidth;
  const yPx = (v) => bottom - (v / yMax) * plotH;

  // O modo depende só da distância vertical (a altura é fixa), então a margem direita é decidida antes de medir a largura.
  const dy = finite(spentV) && finite(expectedV) ? Math.abs(yPx(spentV) - yPx(expectedV)) : Infinity;
  const nearEnd = N - day <= SIDE_END_DAYS;
  const close = dy < FAR_PX;
  const mode = day <= SIDE_START_DAYS ? "side" : close ? (nearEnd ? "side" : "stacked") : "far";
  const reserveRight = mode === "side" && nearEnd ? Math.max(sSize.w, eSize.w) + DOT_R + SPENT_ARROW + 4 - CHART.margin.right : 0;
  const right = width - CHART.margin.right - Math.max(0, reserveRight);
  const xPx = (d) => left + ((d - 1) / (N - 1)) * (right - left);

  const toLine = (series) => series.map((v, i) => (finite(v) ? { x: xPx(i + 1), y: yPx(v) } : null)).filter(Boolean);
  const lines = { spent: toLine(spentSeries), expected: toLine(expectedSeries), committed: toLine(committedSeries) };
  const bounds = { left: 2, top: 2, right: width - 2, bottom: height - 2 };
  const result = {
    mode,
    yMax,
    ticks: yAxisTicks(yMax),
    plot: { left, top, right, bottom },
    bounds,
    margins: { top, right: CHART.margin.right + Math.max(0, reserveRight), left: CHART.margin.left },
    reserveRight: Math.max(0, reserveRight),
    lines,
    spent: null,
    expected: null,
  };
  if (!finite(spentV) || !finite(expectedV)) return result;

  const dots = { spent: { x: xPx(day), y: yPx(spentV) }, expected: { x: xPx(day), y: yPx(expectedV) } };
  const sizes = { spent: sSize, expected: eSize };
  const obstacles = [lines.spent, lines.expected, lines.committed];

  /* Posição ideal de cada rótulo. */
  const spentHigher = dots.spent.y < dots.expected.y; // y menor = mais alto na tela
  const placementOf = { spent: "above", expected: "above" };
  if (mode === "stacked") {
    if (spentHigher) placementOf.expected = "below";
    else placementOf.spent = "below";
  } else if (mode === "side") {
    placementOf.spent = "right";
    placementOf.expected = "right";
  }

  const gapOf = (k) => (k === "spent" ? SPENT_ARROW : TAG_GAP);
  const sideCenters = () => {
    const hi = spentHigher ? "spent" : "expected";
    const lo = hi === "spent" ? "expected" : "spent";
    const [cHi, cLo] = separateFromMidpoint(dots[hi].y, dots[lo].y, sizes[hi].h, sizes[lo].h);
    return { [hi]: cHi, [lo]: cLo };
  };
  const centers = mode === "side" ? sideCenters() : null;
  const hiKind = spentHigher ? "spent" : "expected";

  const baseBox = (kind) => {
    const { w, h } = sizes[kind];
    const dot = dots[kind];
    const place = placementOf[kind];
    if (place === "right") return { x: dot.x + DOT_R + gapOf(kind), y: centers[kind] - h / 2, w, h };
    const x = dot.x - w / 2;
    const y = place === "above" ? dot.y - DOT_R - gapOf(kind) - h : dot.y + DOT_R + gapOf(kind);
    return { x, y, w, h };
  };

  const inBounds = (b) => b.x >= bounds.left && b.x + b.w <= bounds.right && b.y >= bounds.top && b.y + b.h <= bounds.bottom;
  const clean = (b, placed) =>
    inBounds(b) && !obstacles.some((pl) => rectHitsPolyline(b, pl, 1.5)) && !(placed && overlaps(b, placed, 2));

  /* Deslocamentos candidatos, do menor para o maior; o rótulo só se afasta do ponto, nunca o atravessa. */
  const STEP = 4;
  const offsets = (kind) => {
    const place = placementOf[kind];
    const out = [];
    for (let ix = 0; ix <= 30; ix += 1) {
      for (let iy = 0; iy <= 12; iy += 1) {
        const mx = ix * STEP;
        const my = iy * STEP;
        const xs = place === "right" ? [mx] : mx === 0 ? [0] : [mx, -mx];
        const dirY = place === "below" ? 1 : place === "above" ? -1 : kind === hiKind ? -1 : 1;
        for (const sx of xs) out.push({ dx: sx, dy: my * dirY, cost: mx + my * 1.5 + (sx < 0 ? 0.01 : 0) });
      }
    }
    return out.sort((a, b) => a.cost - b.cost);
  };

  const settle = (kind, placed) => {
    const base = baseBox(kind);
    for (const o of offsets(kind)) {
      const b = { ...base, x: base.x + o.dx, y: base.y + o.dy };
      if (clean(b, placed)) return b;
    }
    return base; // sem saída limpa: fica na posição ideal
  };

  const spentBox = settle("spent", null);
  const expectedBox = settle("expected", spentBox);

  const arrowFor = (box, place, dot) => {
    if (place === "right") {
      const y = Math.min(Math.max(dot.y, box.y + 6), box.y + box.h - 6);
      return { side: "left", tip: { x: dot.x + DOT_R, y: dot.y }, base: { x: box.x, y } };
    }
    const x = Math.min(Math.max(dot.x, box.x + 10), box.x + box.w - 10);
    return place === "above"
      ? { side: "bottom", tip: { x: dot.x, y: dot.y - DOT_R }, base: { x, y: box.y + box.h } }
      : { side: "top", tip: { x: dot.x, y: dot.y + DOT_R }, base: { x, y: box.y } };
  };

  result.spent = { placement: placementOf.spent, box: spentBox, dot: dots.spent, arrow: arrowFor(spentBox, placementOf.spent, dots.spent) };
  result.expected = { placement: placementOf.expected, box: expectedBox, dot: dots.expected };
  return result;
}
