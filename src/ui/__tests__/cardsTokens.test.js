import { describe, expect, it } from "vitest";
import * as tokens from "../tokens.js";
import * as typography from "../typography.js";

const { T, RADIUS, BAR_H, SIZE, CONTROL_H, PILL_PAD, WALLET, LAYOUT, OPACITY, SHOWCASE, MOTION, ON_DARK, TOUCH_TARGET } = tokens;
const { TYPE, MONEY_SIZES, WALLET_TYPE } = typography;

// ------------------------------------------------------------ cor (sRGB -> Lab -> CIEDE2000)
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lab = ([r, g, b]) => {
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const fx = f((0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047);
  const fy = f(0.2126729 * R + 0.7151522 * G + 0.072175 * B);
  const fz = f((0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
};
const deltaE = (h1, h2) => {
  const [L1, a1, b1] = lab(rgb(h1));
  const [L2, a2, b2] = lab(rgb(h2));
  const rad = Math.PI / 180;
  const deg = 180 / Math.PI;
  const Cb = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);
  const hp = (b, a) => (b === 0 && a === 0 ? 0 : ((Math.atan2(b, a) * deg) + 360) % 360);
  const h1p = hp(b1, a1p);
  const h2p = hp(b2, a2p);
  let dh = 0;
  if (C1p * C2p) {
    dh = h2p - h1p;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
  }
  const dL = L2 - L1;
  const dC = C2p - C1p;
  const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin((dh * rad) / 2);
  const Lb = (L1 + L2) / 2;
  const Cbp = (C1p + C2p) / 2;
  let hb = h1p + h2p;
  if (C1p * C2p) {
    if (Math.abs(h1p - h2p) > 180) hb += h1p + h2p < 360 ? 360 : -360;
    hb /= 2;
  }
  const Tt = 1 - 0.17 * Math.cos((hb - 30) * rad) + 0.24 * Math.cos(2 * hb * rad) + 0.32 * Math.cos((3 * hb + 6) * rad) - 0.2 * Math.cos((4 * hb - 63) * rad);
  const dt = 30 * Math.exp(-(((hb - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lb - 50) ** 2) / Math.sqrt(20 + (Lb - 50) ** 2);
  const Sc = 1 + 0.045 * Cbp;
  const Sh = 1 + 0.015 * Cbp * Tt;
  const Rt = -Math.sin(2 * dt * rad) * Rc;
  return Math.sqrt((dL / Sl) ** 2 + (dC / Sc) ** 2 + (dH / Sh) ** 2 + Rt * (dC / Sc) * (dH / Sh));
};
const luminance = (h) => {
  const [r, g, b] = rgb(h).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// ------------------------------------------------------------ tabela §2.1-B (valores exatos)
describe("T: cores e sombras novas", () => {
  it.each([
    ["scrimDeep", "rgba(15,15,13,0.66)"],
    ["teal", "#14B8A6"],
    ["tealBar", "#99F6E4"],
    ["tealDeep", "#0F766E"],
    ["purpleNight", "#4C1D95"],
    ["purpleSoft", "#C4B5FD"],
    ["redBorder", "#FECACA"],
    ["blueBorder", "#BFDBFE"],
    ["lift", "0 24px 48px rgba(15,15,13,0.35)"],
  ])("T.%s", (k, v) => expect(T[k]).toBe(v));

  it("purpleSoft repete o hex de darkPurple de propósito, e o motivo está no código (T134)", async () => {
    expect(T.purpleSoft).toBe(T.darkPurple);
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../tokens.js", import.meta.url), "utf8");
    expect(src).toMatch(/T134/);
  });
});

describe("RADIUS, BAR_H, SIZE, CONTROL_H e afins", () => {
  it("RADIUS", () => {
    expect(RADIUS.walletCard).toBe(18);
    expect(RADIUS.barTop).toBe("8px 8px 3px 3px");
    expect(RADIUS.barTopSm).toBe("6px 6px 2px 2px");
    expect(RADIUS.barTopXs).toBe("3px 3px 1px 1px");
    expect(RADIUS.sm).toBe(4);
  });
  it("BAR_H", () => {
    expect(BAR_H.split).toBe(12);
    expect(BAR_H.thin).toBe(4);
  });
  it("CONTROL_H (lg = TOUCH_TARGET)", () => {
    expect(CONTROL_H).toEqual({ xs: 32, sm: 36, md: 40, lg: 44, xl: 48, cta: 52 });
    expect(CONTROL_H.lg).toBe(TOUCH_TARGET);
  });
  it("PILL_PAD", () => expect(PILL_PAD).toBe("3px 10px"));
  it("SIZE", () => {
    expect(SIZE).toMatchObject({
      categoryPillMax: 160, swatch: 8, swatchMd: 10, swatchLg: 12, alertTagCol: 72, donut: 132, donutRing: 22,
      drawerW: 460, purchaseDrawer: 480, dialog: 500, dialogWide: 560,
      parcelChart: { h: 210, hMobile: 120, barPct: 72, barMax: 160, barWMax: 112, top: 30 },
      miniChart: { w: 54, h: 22, bar: 6 },
    });
  });
  it("WALLET, LAYOUT, OPACITY", () => {
    expect(WALLET).toEqual({ w: 380, h: 220, hMobile: 176, peek: 52, peekMobile: 40, scaleStep: 0.04, visible: 3, lift: 56 });
    expect(LAYOUT).toEqual({ walletCol: 380, sideColXL: 480 });
    expect(OPACITY.forecast).toBe(0.42);
  });
  it("SHOWCASE", () => {
    expect(SHOWCASE).toEqual({ inset: { top: 48, side: 88, bottom: 24 }, pad: "28px 72px 28px 28px", gapX: 20, gapY: 24, caption: 44, maxCard: 380, minCard: 8, band: 80 });
  });
  it("ON_DARK (rgba de T.surface)", () => {
    expect(ON_DARK).toEqual({
      chip: "rgba(255,255,255,0.22)", decoA: "rgba(255,255,255,0.1)", decoB: "rgba(255,255,255,0.07)", muted: "rgba(255,255,255,0.85)",
      btn: "rgba(255,255,255,0.14)", btnHover: "rgba(255,255,255,0.26)", dot: "rgba(255,255,255,0.35)",
    });
    expect(T.surface).toBe("#FFFFFF");
  });
  it("MOTION", () => {
    expect(Object.values(MOTION.duration)).toEqual([120, 140, 150, 160, 170, 180, 200, 220, 260, 300, 320, 380, 420, 460, 500, 700]);
    expect(Object.keys(MOTION.duration)[0]).toBe("d120");
    expect(Object.keys(MOTION.duration).at(-1)).toBe("d700");
    expect(MOTION.ease).toEqual({
      easeOut: "cubic-bezier(0.23,1,0.32,1)", spring: "cubic-bezier(0.34,1.56,0.64,1)", inOut: "cubic-bezier(0.77,0,0.175,1)",
      pop: "cubic-bezier(0.34,1.32,0.64,1)", exit: "cubic-bezier(0.55,0,1,0.45)", sheet: "cubic-bezier(0.32,0.72,0,1)",
    });
    expect([MOTION.holdMs, MOTION.dragPx, MOTION.swipePx, MOTION.wheelMs, MOTION.stagger]).toEqual([450, 36, 40, 550, { base: 25, small: 15 }]);
  });
});

describe("TYPE, MONEY_SIZES e WALLET_TYPE novos (tamanho/peso/lh/ls)", () => {
  const pick = (s) => [s.fontSize, s.fontWeight, s.lineHeight, s.letterSpacing, s.textTransform];
  it.each([
    ["largeTitle", [34, 700, 1.2, "-0.02em", undefined]],
    ["button", [14, 600, 1.5, undefined, undefined]],
    ["buttonSm", [13, 600, 1.5, undefined, undefined]],
    ["buttonMobile", [15, 600, 1.5, undefined, undefined]],
    ["buttonLg", [16, 600, 1.5, undefined, undefined]],
    ["emptyTitle", [30, 700, 1.2, "-0.02em", undefined]],
    ["emptyTitleMobile", [24, 700, 1.2, "-0.02em", undefined]],
    ["tab", [14, 500, 1.5, undefined, undefined]],
    ["input", [15, 500, 1.5, undefined, undefined]],
    ["inputMobile", [16, 400, 1.5, undefined, undefined]],
    ["navAction", [17, 500, 1.5, undefined, undefined]],
    ["tableHead", [11, 700, 1.5, undefined, "uppercase"]],
    ["caption", [11, 400, 1.5, undefined, undefined]],
    ["captionStrong", [11, 600, 1.5, undefined, undefined]],
    ["axisLabel", [11, 500, 1.5, undefined, undefined]],
    ["axisLabelActive", [11, 700, 1.5, undefined, undefined]],
    ["chartAxis", [10, 400, 1.5, undefined, undefined]],
    ["chartAxisActive", [10, 700, 1.5, undefined, undefined]],
  ])("TYPE.%s", (k, v) => expect(pick(TYPE[k])).toEqual(v));

  it.each([
    ["metric", [28, 600, 1.1, "-0.02em"]],
    ["display", [36, 600, 1.05, "-0.02em"]],
    ["invoice", [44, 600, 1.05, "-0.02em"]],
  ])("MONEY_SIZES.%s", (k, v) => expect(pick(MONEY_SIZES[k]).slice(0, 4)).toEqual(v));

  it.each([
    ["name", [16, 700, 1.5, undefined]],
    ["last", [13, 400, 1.5, undefined]],
    ["meta", [11, 400, 1.5, undefined]],
    ["strip", [15, 700, 1.5, undefined]],
    ["label", [12, 400, 1.5, undefined]],
    ["amount", [30, 600, 1.1, "-0.02em"]],
    ["foot", [12, 400, 1.5, undefined]],
    ["brand", [14, 700, 1.5, "0.04em"]],
    ["gName", [14, 700, 1.5, undefined]],
    ["gAmount", [24, 600, 1.1, undefined]],
    ["gBrand", [12, 700, 1.5, undefined]],
  ])("WALLET_TYPE.%s", (k, v) => {
    expect(pick(WALLET_TYPE[k]).slice(0, 4)).toEqual(v);
    expect(WALLET_TYPE[k].textTransform).toBeUndefined();
  });

  it("todo estilo novo é Geist tabular e congelado", () => {
    for (const s of [TYPE.largeTitle, TYPE.caption, MONEY_SIZES.metric, WALLET_TYPE.name]) {
      expect(s.fontFamily).toMatch(/Geist/);
      expect(s.fontVariantNumeric).toBe("tabular-nums");
      expect(Object.isFrozen(s)).toBe(true);
    }
  });
});

// ------------------------------------------------------------ funções
const PURPLE = "#7C3AED";
const PALETTE = ["#7C3AED", "#F59E0B", "#3B82F6", "#059669", "#DC2626", "#14B8A6", "#EC4899", "#FACC15", "#6B7280", "#84CC16", "#F97316", "#0EA5E9"];

describe("colorTone", () => {
  it.each([
    ["strong", "#4C1D95"],
    ["mid", "#A78BFA"],
    ["light", "#C4B5FD"],
    ["tint", "#EDE9FE"],
  ])("roxo %s fica a ΔE2000 ≤ 3 do exemplo da prancha", (tone, expected) => {
    expect(deltaE(tokens.colorTone(PURPLE, tone), expected)).toBeLessThanOrEqual(3);
  });

  it("faint fica entre light e tint (luminância)", () => {
    const [l, f, t] = ["light", "faint", "tint"].map((n) => luminance(tokens.colorTone(PURPLE, n)));
    expect(l).toBeLessThan(f);
    expect(f).toBeLessThan(t);
  });

  it.each(PALETTE)("%s: strong ≥ 4,5:1 sobre T.surface e T.ink ≥ 4,5:1 sobre tint", (c) => {
    expect(contrast(tokens.colorTone(c, "strong"), T.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(T.ink, tokens.colorTone(c, "tint"))).toBeGreaterThanOrEqual(4.5);
  });

  it("ordem de claridade: strong < base < light < faint < tint", () => {
    const lum = ["strong", "light", "faint", "tint"].map((n) => luminance(tokens.colorTone(PURPLE, n)));
    expect(lum).toEqual([...lum].sort((a, b) => a - b));
    expect(luminance(tokens.colorTone(PURPLE, "strong"))).toBeLessThan(luminance(PURPLE));
  });

  it("cor nula, vazia ou inválida usa T.categoryNeutral como base", () => {
    for (const bad of [null, undefined, "", "roxo", "#12"]) {
      expect(tokens.colorTone(bad, "light")).toBe(tokens.colorTone(T.categoryNeutral, "light"));
    }
  });

  it("aceita #RGB e minúsculas", () => {
    expect(tokens.colorTone("#73e", "tint")).toBe(tokens.colorTone("#7733EE", "tint"));
    expect(tokens.colorTone("#7c3aed", "light")).toBe(tokens.colorTone("#7C3AED", "light"));
  });

  it("tom desconhecido devolve a própria base", () => {
    expect(tokens.colorTone(PURPLE, "nope")).toBe(PURPLE);
  });

  it("devolve sempre #RRGGBB maiúsculo", () => {
    for (const c of PALETTE) for (const t of ["strong", "mid", "light", "faint", "tint"]) expect(tokens.colorTone(c, t)).toMatch(/^#[0-9A-F]{6}$/);
  });
});

describe("cardArtGradient", () => {
  const parse = (g) => /^linear-gradient\(135deg, (#[0-9A-Fa-f]{6}) 0%, (#[0-9A-F]{6}) 100%\)$/.exec(g);
  it.each([
    ["Loja", "#F59E0B", "#B45309"],
    ["Principal", "#8B5CF6", "#4C1D95"],
    ["Travel", "#3B82F6", "#1E3A8A"],
  ])("%s: lado claro = cor do cartão; escuro a ΔE ≤ 3 da prancha", (_n, light, dark) => {
    const m = parse(tokens.cardArtGradient(light));
    expect(m).not.toBeNull();
    expect(m[1].toUpperCase()).toBe(light);
    expect(deltaE(m[2], dark)).toBeLessThanOrEqual(3);
  });

  it("o lado escuro é sempre mais escuro que o claro", () => {
    for (const c of PALETTE) {
      const m = parse(tokens.cardArtGradient(c));
      expect(luminance(m[2])).toBeLessThan(luminance(m[1]));
    }
  });

  it("cor nula parte de T.categoryNeutral", () => {
    expect(tokens.cardArtGradient(null)).toBe(tokens.cardArtGradient(T.categoryNeutral));
    expect(parse(tokens.cardArtGradient(null))[1]).toBe(T.categoryNeutral);
  });
});

describe("ringGlow", () => {
  it("0 0 18px 4px com 45% da cor", () => {
    expect(tokens.ringGlow("#7C3AED")).toBe("0 0 18px 4px color-mix(in srgb, #7C3AED 45%, transparent)");
  });
  it("cor nula usa T.categoryNeutral", () => {
    expect(tokens.ringGlow(null)).toBe(`0 0 18px 4px color-mix(in srgb, ${T.categoryNeutral} 45%, transparent)`);
  });
});
