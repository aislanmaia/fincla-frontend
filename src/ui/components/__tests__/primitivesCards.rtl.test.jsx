// @vitest-environment jsdom
import React from "react";
import { cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { Badge, Btn, ProgBar } from "../primitives.jsx";
import userEvent from "@testing-library/user-event";
import { RADIUS, T } from "../../tokens";
import { TYPE } from "../../typography";

afterEach(cleanup);

const css = (el) => getComputedStyle(el);
// jsdom não tem PointerEvent: o tipo do ponteiro vai por propriedade no evento.
const pointer = (type, el, pointerType = "mouse") => {
  const ev = createEvent[type](el);
  Object.defineProperty(ev, "pointerType", { value: pointerType });
  fireEvent(el, ev);
};
const btn = (props = {}) => {
  render(<Btn {...props}>Ok</Btn>);
  return screen.getByRole("button", { name: "Ok" });
};

// Estilo de HOJE (antes do épico Cartões), fixado como valor: `outGray` e o `variant` padrão não podem mudar.
const OUT_GRAY = { backgroundColor: "transparent", color: "rgb(55, 65, 81)", borderTopWidth: "1.5px", borderTopColor: "rgb(226, 229, 234)", padding: "8px 14px", borderRadius: "9px", fontSize: "12px", fontWeight: "600", opacity: "1" };
const expectOutGray = (el) => {
  const c = css(el);
  for (const [k, v] of Object.entries(OUT_GRAY)) expect(c[k], k).toBe(v);
};

describe("Btn: o que já existe não muda", () => {
  it("outGray tem o estilo de sempre", () => expectOutGray(btn({ variant: "outGray" })));
  it("o variant padrão (outline) cai em outGray, igual a hoje", () => expectOutGray(btn()));
  it("`small` segue 5px 10px / 11px", () => {
    const c = css(btn({ variant: "outGray", small: true }));
    expect([c.padding, c.fontSize]).toEqual(["5px 10px", "11px"]);
  });
  it("dark: hover vira opacidade .82 e volta (comportamento de produção)", () => {
    const el = btn({ variant: "dark" });
    fireEvent.mouseEnter(el);
    expect(css(el).opacity).toBe("0.82");
    fireEvent.mouseLeave(el);
    expect(css(el).opacity).toBe("1");
  });
  it("sem `size` não há altura fixa", () => expect(btn().style.height).toBe(""));
});

describe('Btn variant="secondary"', () => {
  it("fundo T.surface, texto T.ink, borda de 1px T.border", () => {
    const c = css(btn({ variant: "secondary" }));
    expect([c.backgroundColor, c.color, c.borderTopWidth, c.borderTopColor]).toEqual(["rgb(255, 255, 255)", "rgb(15, 15, 13)", "1px", "rgb(226, 229, 234)"]);
  });
  it("hover: fundo T.surfaceHov e borda T.borderHov, SEM mudar a opacidade; sair desfaz", () => {
    const el = btn({ variant: "secondary" });
    fireEvent.mouseEnter(el);
    expect(el.style.background).toBe("rgb(249, 250, 251)");
    expect(css(el).borderTopColor).toBe("rgb(209, 213, 219)");
    expect(css(el).opacity).toBe("1");
    fireEvent.mouseLeave(el);
    expect(css(el).backgroundColor).toBe("rgb(255, 255, 255)");
    expect(css(el).borderTopColor).toBe("rgb(226, 229, 234)");
  });
  it("desabilitado não reage ao hover", () => {
    const el = btn({ variant: "secondary", disabled: true });
    fireEvent.mouseEnter(el);
    expect(css(el).backgroundColor).toBe("rgb(255, 255, 255)");
  });
});

describe("Btn: pressionado (:active) opacidade .82 em todas as variantes, por eventos de ponteiro", () => {
  it.each(["dark", "secondary", "outGray", "outRed", "ghost"])("%s", (variant) => {
    const el = btn({ variant });
    pointer("pointerDown", el);
    expect(css(el).opacity).toBe("0.82");
    pointer("pointerUp", el);
    // Soltou sobre o botão com mouse: as de hover por opacidade seguem em .82 até o mouse sair; a secondary volta a 1.
    expect(css(el).opacity).toBe(variant === "secondary" ? "1" : "0.82");
    fireEvent.mouseLeave(el);
    expect(css(el).opacity).toBe("1");
  });
  it("pointerleave solta (o React ouve pointerout/pointerover: fireEvent.pointerLeave dispara os dois)", () => {
    const el = btn({ variant: "secondary" });
    pointer("pointerDown", el);
    fireEvent.pointerLeave(el);
    expect(css(el).opacity).toBe("1");
  });
  it("pointercancel solta", () => {
    const el = btn({ variant: "secondary" });
    pointer("pointerDown", el);
    pointer("pointerCancel", el);
    expect(css(el).opacity).toBe("1");
  });
  it("toque: ao soltar, o hover emulado do secondary é limpo (fundo e borda voltam) e a opacidade a 1", () => {
    const el = btn({ variant: "secondary" });
    pointer("pointerDown", el, "touch");
    fireEvent.mouseEnter(el); // o navegador emula o hover depois do toque
    pointer("pointerUp", el, "touch");
    expect(css(el).backgroundColor).toBe("rgb(255, 255, 255)");
    expect(css(el).borderTopColor).toBe("rgb(226, 229, 234)");
    expect(css(el).opacity).toBe("1");
  });
  it("toque numa variante de hover por opacidade também volta a 1 ao soltar", () => {
    const el = btn({ variant: "dark" });
    pointer("pointerDown", el, "touch");
    pointer("pointerUp", el, "touch");
    expect(css(el).opacity).toBe("1");
  });
  it("toque, ordem real (pointerdown → pointerup → mouseenter emulado): o hover emulado do secondary é ignorado", () => {
    const el = btn({ variant: "secondary" });
    pointer("pointerDown", el, "touch");
    pointer("pointerUp", el, "touch");
    fireEvent.mouseEnter(el);
    expect(css(el).backgroundColor).toBe("rgb(255, 255, 255)");
    expect(css(el).borderTopColor).toBe("rgb(226, 229, 234)");
    expect(css(el).opacity).toBe("1");
  });
  it("toque, ordem real, variante de hover por opacidade: a opacidade segue 1", () => {
    const el = btn({ variant: "dark" });
    pointer("pointerDown", el, "touch");
    pointer("pointerUp", el, "touch");
    fireEvent.mouseEnter(el);
    expect(css(el).opacity).toBe("1");
  });
  it("só o PRÓXIMO mouseenter após o toque é ignorado: o mouse depois volta a ter hover", () => {
    const el = btn({ variant: "dark" });
    pointer("pointerDown", el, "touch");
    pointer("pointerUp", el, "touch");
    fireEvent.mouseEnter(el);
    fireEvent.mouseLeave(el);
    fireEvent.mouseEnter(el);
    expect(css(el).opacity).toBe("0.82");
  });
  it("desabilitado não escurece ao pressionar (fica em .48)", () => {
    const el = btn({ variant: "secondary", disabled: true });
    pointer("pointerDown", el);
    expect(css(el).opacity).toBe("0.48");
  });
  it("os handlers do chamador (ponteiro e mouse) continuam sendo chamados", () => {
    const calls = [];
    const el = btn({
      variant: "secondary",
      onPointerDown: () => calls.push("pd"), onPointerUp: () => calls.push("pu"), onPointerCancel: () => calls.push("pc"), onPointerLeave: () => calls.push("pl"),
      onMouseDown: () => calls.push("md"), onMouseUp: () => calls.push("mu"), onFocus: () => calls.push("f"), onBlur: () => calls.push("b"),
    });
    pointer("pointerDown", el);
    pointer("pointerUp", el);
    pointer("pointerCancel", el);
    fireEvent.pointerLeave(el);
    fireEvent.mouseDown(el);
    fireEvent.mouseUp(el);
    fireEvent.focus(el);
    fireEvent.blur(el);
    expect(calls).toEqual(["pd", "pu", "pc", "pl", "md", "mu", "f", "b"]);
  });
});

// O jsdom só acerta `:focus-visible` na primeira vez; o teste fixa a resposta do navegador (teclado = true, mouse = false).
const stubFocusVisible = (value) => {
  const original = Element.prototype.matches;
  Element.prototype.matches = function matches(selector) {
    return selector === ":focus-visible" ? value : original.call(this, selector);
  };
  return () => { Element.prototype.matches = original; };
};

describe("Btn: anel de foco só nas variantes e tamanhos novos (teclado)", () => {
  const ring = ["2px solid #2563EB", "2px"];
  const focusByTab = async (props) => {
    const user = userEvent.setup();
    const el = btn(props);
    await user.tab();
    return el;
  };
  let restore;
  beforeEach(() => { restore = stubFocusVisible(true); });
  afterEach(() => restore());
  it("foco por mouse (sem :focus-visible) não desenha o anel", async () => {
    restore();
    restore = stubFocusVisible(false);
    const el = await focusByTab({ variant: "secondary" });
    expect(el.style.outline).toBe("");
  });
  it("secondary", async () => {
    const el = await focusByTab({ variant: "secondary" });
    expect([el.style.outline, el.style.outlineOffset]).toEqual(ring);
    el.blur();
    expect(el.style.outline).toBe("");
  });
  it.each(["sm", "md", "lg", "xl", "cta"])("size %s (mesmo em variante antiga)", async (size) => {
    const el = await focusByTab({ variant: "dark", size });
    expect([el.style.outline, el.style.outlineOffset]).toEqual(ring);
  });
  it("variantes antigas sem size seguem sem anel (estilo de hoje)", async () => {
    const el = await focusByTab({ variant: "outGray" });
    expect(el.style.outline).toBe("");
  });
});

describe("Btn size (T133)", () => {
  it.each([
    ["sm", 36, TYPE.buttonSm, RADIUS.controlSm],
    ["md", 40, TYPE.button, RADIUS.control],
    ["lg", 44, TYPE.button, RADIUS.control],
    ["xl", 48, TYPE.buttonMobile, RADIUS.chip],
    ["cta", 52, TYPE.buttonLg, RADIUS.chip],
  ])("%s: altura %i, texto e raio do token", (size, h, type, radius) => {
    const c = css(btn({ variant: "secondary", size }));
    expect(c.height).toBe(`${h}px`);
    expect([c.fontSize, c.fontWeight]).toEqual([`${type.fontSize}px`, String(type.fontWeight)]);
    expect(c.borderRadius).toBe(`${radius}px`);
  });
  it("`style` de quem usa continua vencendo (ex.: largura do CTA)", () => {
    expect(btn({ size: "cta", style: { padding: "0 28px" } }).style.padding).toBe("0px 28px");
  });
  it("`full` continua valendo", () => expect(btn({ size: "md", full: true }).style.width).toBe("100%"));
});

describe("Badge", () => {
  const badge = (props) => {
    render(<Badge {...props}>Nova</Badge>);
    return screen.getByText("Nova");
  };
  it("padrão: 11/600, pad 2px 7px (como hoje)", () => {
    const c = css(badge({}));
    expect([c.fontSize, c.fontWeight, c.padding]).toEqual(["11px", "600", "2px 7px"]);
  });
  it('variant="verdict": TYPE.verdict (11/700, ls .02em) e pad 2px 8px', () => {
    const c = css(badge({ variant: "verdict" }));
    expect([c.fontSize, c.fontWeight, c.padding, c.letterSpacing]).toEqual(["11px", "700", "2px 8px", "0.02em"]);
  });
  it("color e bg continuam valendo no verdict", () => {
    const c = css(badge({ variant: "verdict", color: T.redDeep, bg: T.redLight }));
    expect([c.color, c.backgroundColor]).toEqual(["rgb(185, 28, 28)", "rgb(254, 242, 242)"]);
  });
});

describe("ProgBar", () => {
  const fill = (props) => render(<ProgBar pct={40} color="#7C3AED" {...props} />).container.firstChild.firstChild;
  it("anima por padrão (como hoje)", () => expect(fill({}).style.animation).toMatch(/progressFill/));
  it("animate={false}: sem animação, mesma largura", () => {
    const el = fill({ animate: false });
    expect(el.style.animation).toBe("");
    expect(el.style.width).toBe("40%");
  });
});
