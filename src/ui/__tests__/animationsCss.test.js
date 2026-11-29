import { describe, expect, it } from "vitest";
import { ANIM_CSS } from "../animations.jsx";

/**
 * O jsdom não aplica CSS nem anima: o movimento da gaveta mora em `ANIM_CSS`. Este teste de contrato prende as
 * regras que o movimento exige (a medição quadro a quadro está no MEDIDAS do pacote). Apagar uma delas deixaria
 * a gaveta aparecer pronta ou deslizar com reduced-motion, sem que nenhum outro teste notasse.
 */
const rule = (selector) => {
  const esc = selector.replace(/[.[\]"=()]/g, "\\$&");
  const m = new RegExp(`${esc}\\s*\\{([^}]*)\\}`).exec(ANIM_CSS);
  return m ? m[1] : null;
};
/** O bloco `@media (prefers-reduced-motion: reduce)` que contém `needle`. */
const reducedBlockWith = (needle) => {
  const blocks = [...ANIM_CSS.matchAll(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n  \}/g)].map((m) => m[1]);
  return blocks.find((b) => b.includes(needle)) ?? null;
};

describe("ANIM_CSS — gaveta lateral (P2)", () => {
  it("a entrada é TRANSIÇÃO (não keyframe): fecha no meio sem salto", () => {
    const panel = rule(".fincla-drawer-panel");
    expect(panel).toMatch(/transition:\s*transform var\(--mo-panel\) var\(--mo-panel-ease\)/);
    expect(panel).not.toMatch(/animation/);
    expect(rule(".fincla-drawer-backdrop")).toMatch(/transition:\s*opacity var\(--mo-panel\)/);
  });

  it("nasce fora da tela (@starting-style): translateX(100%) no painel e opacidade 0 no fundo", () => {
    const start = /@starting-style\s*\{([\s\S]*?)\n  \}/.exec(ANIM_CSS)?.[1] ?? "";
    expect(start).toMatch(/\.fincla-drawer-panel\s*\{\s*transform:\s*translateX\(100%\)/);
    expect(start).toMatch(/\.fincla-drawer-backdrop\s*\{\s*opacity:\s*0/);
  });

  it("a saída (data-state=closing) leva o painel de volta a translateX(100%) e o fundo a 0, em 200 ms", () => {
    expect(rule('.fincla-drawer-backdrop[data-state="closing"]')).toMatch(/opacity:\s*0;\s*transition-duration:\s*200ms/);
    expect(rule('.fincla-drawer-backdrop[data-state="closing"] .fincla-drawer-panel')).toMatch(/transform:\s*translateX\(100%\);\s*transition-duration:\s*200ms/);
  });

  it("reduced-motion: o painel não desloca (só opacidade, 120 ms) e na saída também só esmaece", () => {
    const block = reducedBlockWith(".fincla-drawer-panel");
    expect(block).not.toBeNull();
    expect(block).toMatch(/\.fincla-drawer-panel\s*\{\s*transform:\s*none;\s*opacity:\s*1;\s*transition:\s*opacity 120ms/);
    expect(block).toMatch(/closing"\] \.fincla-drawer-panel\s*\{\s*transform:\s*none;\s*opacity:\s*0/);
  });
});

describe("ANIM_CSS — troca lista ↔ detalhe (P3)", () => {
  it("o conteúdo novo entra de +24 px (ir) ou de -24 px (voltar) em --mo-base", () => {
    expect(ANIM_CSS).toMatch(/@keyframes finclaViewFwd\s*\{\s*from\s*\{\s*opacity:\s*0;\s*transform:\s*translateX\(24px\)/);
    expect(ANIM_CSS).toMatch(/@keyframes finclaViewBack\s*\{\s*from\s*\{\s*opacity:\s*0;\s*transform:\s*translateX\(-24px\)/);
    expect(rule('.fincla-view[data-dir="fwd"]')).toMatch(/finclaViewFwd\s+var\(--mo-base\) var\(--mo-base-ease\)/);
    expect(rule('.fincla-view[data-dir="back"]')).toMatch(/finclaViewBack\s+var\(--mo-base\) var\(--mo-base-ease\)/);
  });

  it("reduced-motion: a troca vira só fade (sem deslocar)", () => {
    const block = reducedBlockWith(".fincla-view");
    expect(block).not.toBeNull();
    expect(block).toMatch(/\.fincla-view\[data-dir\]\s*\{\s*animation-name:\s*fadeIn/);
  });
});

describe("ANIM_CSS — retorno de toque (P7)", () => {
  it("a base da classe zera o fundo do <button> (o inline não pode fazê-lo, ou venceria o :hover)", () => {
    expect(rule(".fincla-press")).toMatch(/background-color:\s*transparent/);
  });

  it("o fundo muda ao tocar (:active sem transição) e o hover só vale com ponteiro fino que passa o mouse", () => {
    expect(rule(".fincla-press:active")).toMatch(/background-color:\s*rgba\(15,15,13,0\.06\);\s*transition-duration:\s*0ms/);
    expect(ANIM_CSS).toMatch(/@media \(hover: hover\) and \(pointer: fine\) \{\s*\.fincla-press:hover/);
  });
});

describe("ANIM_CSS — esqueleto e carregamento (pacote 1)", () => {
  it("a fase 'blank' é invisível (carga < 150 ms não pisca cinza)", () => {
    expect(rule('.fincla-skel[data-phase="blank"]')).toMatch(/visibility:\s*hidden/);
  });

  it("o esqueleto visível entra com fade e pulsa só em opacidade (sem shimmer que desliza)", () => {
    const r = rule('.fincla-skel[data-phase="skeleton"]');
    expect(r).toMatch(/finclaSkelIn/);
    expect(r).toMatch(/finclaSkelPulse/);
    expect(ANIM_CSS).toMatch(/@keyframes finclaSkelPulse\s*\{[^}]*opacity[^}]*\}\s*[^}]*\}/);
    expect(ANIM_CSS).not.toMatch(/@keyframes finclaSkel(In|Pulse)\s*\{[^@]*translate/);
  });

  it("reduced-motion: o esqueleto fica PARADO (sem pulso, sem fade), só opacidade 0,7", () => {
    const block = reducedBlockWith(".fincla-skel");
    expect(block).not.toBeNull();
    expect(block).toMatch(/\.fincla-skel\[data-phase="skeleton"\]\s*\{\s*animation:\s*none;\s*opacity:\s*0\.7/);
  });

  it("o dado que substitui o esqueleto entra só em opacidade (fade), sem deslocar; reduced-motion o encurta a 120 ms", () => {
    expect(rule(".fincla-data-in")).toMatch(/animation:\s*fadeIn var\(--mo-base\)/);
    expect(rule(".fincla-data-in")).not.toMatch(/translate|transform/);
    const root = reducedBlockWith("--mo-base");
    expect(root).toMatch(/--mo-base:\s*120ms/);
  });

  it("reduced-motion: a barra da renda e a marca trocam de largura/posição sem animação", () => {
    const block = reducedBlockWith(".fincla-income-fill");
    expect(block).not.toBeNull();
    expect(block).toMatch(/\.fincla-income-fill[^{]*\{[^}]*transition:\s*none\s*!important/);
    expect(block).toMatch(/\.fincla-income-mark/);
  });
});
