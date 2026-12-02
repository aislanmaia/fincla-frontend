/**
 * Geometria e posição dos rótulos do gráfico de ritmo (prancha `final/ritmo-de-gastos`).
 * Tudo aqui é função pura em pixels do SVG do gráfico: o componente só desenha o que sai daqui.
 *
 * Regras (itens 15 do quadro `final/decisoes`):
 *  - O ponto mais alto leva o rótulo para cima e o mais baixo para baixo, centralizados no ponto;
 *    com os pontos longe um do outro, os dois ficam acima.
 *  - Nos dias 1 a 4, e nos últimos dias com os pontos próximos, os rótulos vão para a direita do
 *    ponto. No fim do período o gráfico reserva margem à direita.
 *  - A seta do gasto é curta (até MAX_STEM, nunca acima de HARD_MAX_STEM) e nasce dentro do balão.
 *    Sem posição limpa perto do ponto em nenhum lugar, o gráfico tenta os rótulos ao lado com margem
 *    à direita (também no meio do mês) e fica com o plano mais limpo (#441).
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
/** Haste (px) entre o balão do gasto e a bolinha: até aqui é o normal. */
export const MAX_STEM = 12;
/**
 * Teto absoluto da haste: só passa de MAX_STEM quando nenhuma posição perto do ponto deixa as
 * linhas livres (p.ex. no celular, dias 2–3, gasto grande no início do mês). Ordem de preferência:
 * haste curta e linhas livres → haste média e linhas livres → haste curta cobrindo a linha.
 */
export const HARD_MAX_STEM = 24;
/** Meia largura da base da seta (px). */
export const ARROW_HALF = 5;
/** Quanto a base da seta entra no balão (px): sem fresta entre os dois. */
export const ARROW_OVERLAP = 2;
/** Seta lateral: quanto o meio da base pode subir/descer do centro da ponta redonda, e o recuo da base. */
const SIDE_ROOT_DY = 3;
const SIDE_ROOT_INSET = 6;

/** Folga do eixo abaixo do zero (fração do máximo): cabe o balão de um ponto rente a R$ 0. */
export const Y_FLOOR_PAD = 0.16;

export const CHART = {
  margin: { top: 40, right: 12, left: 0 },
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

/**
 * Marcas do eixo X: 1, meio e fim, mais o "hoje" quando ele vale. O "hoje" tem prioridade:
 * qualquer outra marca cuja caixa de texto encostaria nele (em pixels, não em dias) sai.
 * Assim o fim (30) continua no eixo com hoje a 2 dias dele, e só cai quando não cabe.
 */
export function planXTicks({ count, today, todayIsNow, pxPerDay }) {
  const base = [...new Set([1, Math.round(count / 2), count])];
  if (!todayIsNow) return base;
  const half = (label) => String(label).length * 3;
  const GAP = 4;
  const fits = (t) => Math.abs(t - today) * pxPerDay >= half("hoje") + half(t) + GAP;
  const ticks = base.filter((t) => t !== today && fits(t));
  ticks.push(today);
  return ticks.sort((a, b) => a - b);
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

/** Comprimento da haste: da borda do balão até a bolinha. */
export const stemLength = (arrow) => Math.hypot(arrow.tip.x - arrow.base.x, arrow.tip.y - arrow.base.y);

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

/* ---------- previsto ---------- */

/**
 * Previsto pela renda mensal do perfil: renda ÷ dias do mês × dia (linear no período).
 * Sem renda conhecida não há previsto: tudo `null` (ausência não vira zero).
 */
export function expectedByIncome(monthlyIncome, count, periodDays, daysInMonth) {
  const income = Number(monthlyIncome);
  if (!Number.isFinite(income) || income <= 0 || !(count > 0)) return Array.from({ length: Math.max(count, 0) }, () => null);
  const total = income * (periodDays / Math.max(daysInMonth, 1));
  return Array.from({ length: count }, (_, i) => Math.round((total / count) * (i + 1)));
}

/* ---------- plano ---------- */

/**
 * @param {{
 *   width: number, height: number, day: number,
 *   spentSeries: (number|null)[], expectedSeries: (number|null)[],
 *   spentText: string, expectedText: string,
 * }} input  séries indexadas por dia-1 (o ponto `i` é o dia `i+1`)
 */
export function planRhythmChart(input) {
  const first = planOnce(input, false);
  if (first.penalty === 0) return first;
  // Sem posição limpa perto do ponto (a seta esticaria ou o balão cobriria uma linha):
  // tenta os rótulos ao lado, com margem à direita, e fica com o plano mais limpo.
  const side = planOnce(input, true);
  return side.penalty < first.penalty ? side : first;
}

function planOnce({ width, height, day, spentSeries, expectedSeries, spentText, expectedText }, forceSide) {
  const N = Math.max(spentSeries.length, expectedSeries.length, 2);
  const finite = (v) => typeof v === "number" && Number.isFinite(v);
  const all = [...spentSeries, ...expectedSeries].filter(finite);
  const yMax = Math.max(1, ...all);
  const yMin = -yMax * Y_FLOOR_PAD;
  const spentV = spentSeries[day - 1];
  const expectedV = expectedSeries[day - 1];
  const hasExpected = finite(expectedV);

  const sSize = labelSize("spent", spentText);
  const eSize = labelSize("expected", expectedText);

  const top = CHART.margin.top;
  const bottom = height - CHART.xAxisHeight;
  const plotH = bottom - top;
  const left = CHART.margin.left + CHART.yAxisWidth;
  const yPx = (v) => bottom - ((v - yMin) / (yMax - yMin)) * plotH;

  // O modo depende só da distância vertical (a altura é fixa), então a margem direita é decidida antes de medir a largura.
  const dy = finite(spentV) && hasExpected ? Math.abs(yPx(spentV) - yPx(expectedV)) : Infinity;
  const nearEnd = N - day <= SIDE_END_DAYS;
  const close = dy < FAR_PX;
  const mode = forceSide || day <= SIDE_START_DAYS ? "side" : close ? (nearEnd ? "side" : "stacked") : "far";
  const widest = hasExpected ? Math.max(sSize.w, eSize.w) : sSize.w;
  const reserveRight = mode === "side" && (nearEnd || forceSide) ? Math.max(0, widest + DOT_R + SPENT_ARROW + 4 - CHART.margin.right) : 0;
  const right = width - CHART.margin.right - reserveRight;
  const xPx = (d) => left + ((d - 1) / (N - 1)) * (right - left);

  const toLine = (series) => series.map((v, i) => (finite(v) ? { x: xPx(i + 1), y: yPx(v) } : null)).filter(Boolean);
  const lines = { spent: toLine(spentSeries), expected: toLine(expectedSeries) };
  const bounds = { left: 2, top: 2, right: width - 2, bottom: height - 2 };
  const result = {
    mode,
    yMax,
    yMin,
    ticks: yAxisTicks(yMax),
    plot: { left, top, right, bottom },
    bounds,
    margins: { top, right: CHART.margin.right + reserveRight, left: CHART.margin.left },
    reserveRight,
    lines,
    spent: null,
    expected: null,
    penalty: 0,
  };
  if (!finite(spentV)) return result;

  const dots = { spent: { x: xPx(day), y: yPx(spentV) } };
  if (hasExpected) dots.expected = { x: xPx(day), y: yPx(expectedV) };
  const kinds = hasExpected ? ["spent", "expected"] : ["spent"];
  const sizes = { spent: sSize, expected: eSize };
  const obstacles = [lines.spent, lines.expected];

  /* Posição ideal de cada rótulo. */
  const spentHigher = !hasExpected || dots.spent.y < dots.expected.y; // y menor = mais alto na tela
  const ideal = { spent: "above", expected: "above" };
  if (mode === "stacked") {
    if (spentHigher) ideal.expected = "below";
    else ideal.spent = "below";
  } else if (mode === "side") {
    ideal.spent = "right";
    ideal.expected = "right";
  }
  const hiKind = spentHigher ? "spent" : "expected";
  let centers = null;
  if (mode === "side" && hasExpected) {
    const loKind = hiKind === "spent" ? "expected" : "spent";
    const [cHi, cLo] = separateFromMidpoint(dots[hiKind].y, dots[loKind].y, sizes[hiKind].h, sizes[loKind].h);
    centers = { [hiKind]: cHi, [loKind]: cLo };
  }

  const gapOf = (k) => (k === "spent" ? SPENT_ARROW : TAG_GAP);
  const baseBox = (kind, place) => {
    const { w, h } = sizes[kind];
    const dot = dots[kind];
    if (place === "right" || place === "left") {
      const cy = centers && place === ideal[kind] ? centers[kind] : dot.y;
      const x = place === "right" ? dot.x + DOT_R + gapOf(kind) : dot.x - DOT_R - gapOf(kind) - w;
      return { x, y: cy - h / 2, w, h };
    }
    const y = place === "above" ? dot.y - DOT_R - gapOf(kind) - h : dot.y + DOT_R + gapOf(kind);
    return { x: dot.x - w / 2, y, w, h };
  };

  const outOfBounds = (b) => b.x < bounds.left || b.x + b.w > bounds.right || b.y < bounds.top || b.y + b.h > bounds.bottom;
  /** Quanto mais alto, pior: sair do gráfico > encavalar > cobrir linha. 0 = posição limpa. */
  const penalty = (b, placed) => {
    let p = 0;
    if (outOfBounds(b)) p += 1000;
    if (placed && overlaps(b, placed, 2)) p += 100;
    for (const pl of obstacles) if (rectHitsPolyline(b, pl, 1.5)) p += 10;
    return p;
  };

  /* O rótulo só se afasta do ponto (nunca o atravessa), do menor deslocamento para o maior. */
  const STEP = 4;
  const offsets = (place, kind) => {
    const out = [];
    for (let ix = 0; ix <= 40; ix += 1) {
      for (let iy = 0; iy <= 14; iy += 1) {
        const mx = ix * STEP;
        const my = iy * STEP;
        const xs = place === "right" ? [mx] : place === "left" ? [-mx] : mx === 0 ? [0] : [mx, -mx];
        const dirY = place === "below" ? 1 : place === "above" ? -1 : kind === hiKind && hasExpected ? -1 : 1;
        for (const sx of xs) out.push({ dx: sx, dy: my * dirY, cost: mx + my * 1.5 + (sx < 0 ? 0.01 : 0) });
      }
    }
    return out.sort((a, b) => a.cost - b.cost);
  };
  const OPPOSITE = { above: "below", below: "above", right: "left", left: "right" };
  const alternatives = (kind) => {
    const first = ideal[kind];
    const rest = [OPPOSITE[first], first === "above" || first === "below" ? "right" : "above", first === "above" || first === "below" ? "left" : "below"];
    return [first, ...rest];
  };

  /**
   * Seta do balão: `tip` na borda da bolinha, `base` onde a haste sai do contorno do balão (mede a
   * haste) e `root`, o meio da base do triângulo, DENTRO do balão. O triângulo nasce dentro da
   * pílula (no trecho reto, ou no centro da ponta redonda), então haste e balão ficam emendados,
   * sem fresta, mesmo quando a seta sai pela ponta arredondada.
   */
  const arrowFor = (box, place, dot) => {
    const r = box.h / 2;
    if (place === "right" || place === "left") {
      const cy = box.y + r;
      // A base fica perto da borda (seta lateral tão encorpada quanto a de cima/baixo) e com os dois
      // cantos dentro da ponta redonda: |y − centro| ≤ 3 e recuo de 6 px cabem no raio de 11.
      const y = Math.min(Math.max(dot.y, cy - SIDE_ROOT_DY), cy + SIDE_ROOT_DY);
      const bulge = Math.sqrt(Math.max(r * r - (y - cy) ** 2, 0));
      const inset = r - SIDE_ROOT_INSET;
      return place === "right"
        ? { side: "left", tip: { x: dot.x + DOT_R, y: dot.y }, base: { x: box.x + r - bulge, y }, root: { x: box.x + inset, y } }
        : { side: "right", tip: { x: dot.x - DOT_R, y: dot.y }, base: { x: box.x + box.w - r + bulge, y }, root: { x: box.x + box.w - inset, y } };
    }
    const x = Math.min(Math.max(dot.x, box.x + r + ARROW_HALF), box.x + box.w - r - ARROW_HALF);
    return place === "above"
      ? { side: "bottom", tip: { x: dot.x, y: dot.y - DOT_R }, base: { x, y: box.y + box.h }, root: { x, y: box.y + box.h - ARROW_OVERLAP } }
      : { side: "top", tip: { x: dot.x, y: dot.y + DOT_R }, base: { x, y: box.y }, root: { x, y: box.y + ARROW_OVERLAP } };
  };

  /** Primeira posição limpa (preferindo a ideal, depois as alternativas); sem nenhuma, a de menor penalidade. */
  const settle = (kind, placed) => {
    let best = null;
    for (const place of alternatives(kind)) {
      const base = baseBox(kind, place);
      for (const o of offsets(place, kind)) {
        const b = { ...base, x: base.x + o.dx, y: base.y + o.dy };
        let p = penalty(b, placed);
        if (kind === "spent") {
          const stem = stemLength(arrowFor(b, place, dots.spent));
          if (stem > HARD_MAX_STEM) p += 50;
          else if (stem > MAX_STEM) p += 5;
        }
        if (p === 0) return { place, box: b };
        if (!best || p < best.p) best = { p, place, box: b };
      }
    }
    return best;
  };

  const s = settle("spent", null);
  result.spent = { placement: s.place, box: s.box, dot: dots.spent, arrow: arrowFor(s.box, s.place, dots.spent) };
  result.penalty = s.p ?? 0;
  if (hasExpected) {
    const e = settle("expected", s.box);
    result.expected = { placement: e.place, box: e.box, dot: dots.expected };
    result.penalty += e.p ?? 0;
  }
  return result;
}
