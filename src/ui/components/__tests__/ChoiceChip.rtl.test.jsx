// @vitest-environment jsdom
import React from "react";
import { cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ChoiceChip } from "../ChoiceChip.jsx";
import { smallTouchTargets } from "../../../test/touchTargets.js";

afterEach(cleanup);

const visual = () => screen.getByRole("button").firstChild;

describe("ChoiceChip", () => {
  it.each([32, 36])("visual de %i com alvo de 44 embutido, sem mudar a altura no layout", (height) => {
    render(<ChoiceChip label="Tudo" height={height} onClick={() => {}} />);
    const btn = screen.getByRole("button", { name: "Tudo" });
    expect([btn.style.height, btn.style.minHeight]).toEqual(["44px", "44px"]);
    expect(visual().style.height).toBe(`${height}px`);
    expect(btn.style.margin).toBe(`${-(44 - height) / 2}px`); // vertical e horizontal: o layout fica com a caixa do visual
    expect(smallTouchTargets(document.body)).toEqual([]);
  });

  it("padrão: T.surface, borda T.border, T.ink", () => {
    render(<ChoiceChip label="Tudo" onClick={() => {}} />);
    const v = visual();
    expect([v.style.backgroundColor, v.style.borderColor, v.style.color]).toEqual(["rgb(255, 255, 255)", "rgb(226, 229, 234)", "rgb(15, 15, 13)"]);
  });

  it("selected (CC.05): fundo e borda T.ink, texto T.surface, aria-pressed true", () => {
    render(<ChoiceChip label="Tudo" selected onClick={() => {}} />);
    expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "true");
    const v = visual();
    expect([v.style.backgroundColor, v.style.borderColor, v.style.color]).toEqual(["rgb(15, 15, 13)", "rgb(15, 15, 13)", "rgb(255, 255, 255)"]);
  });

  it('tone="active" (CC.40): borda T.blue, fundo T.blueLight, texto T.blueDeep', () => {
    render(<ChoiceChip label="Pagas: últimas 6 ▾" tone="active" onClick={() => {}} />);
    const v = visual();
    expect([v.style.backgroundColor, v.style.borderColor, v.style.color]).toEqual(["rgb(239, 246, 255)", "rgb(37, 99, 235)", "rgb(29, 78, 216)"]);
  });

  it("clique e teclado (Enter/Espaço) chamam onClick; desabilitado não chama", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<ChoiceChip label="Tudo" onClick={onClick} />);
    await user.click(screen.getByRole("button"));
    screen.getByRole("button").focus();
    await user.keyboard("{Enter} ");
    expect(onClick).toHaveBeenCalledTimes(3);
    rerender(<ChoiceChip label="Tudo" onClick={onClick} disabled />);
    await user.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledTimes(3);
  });
});

// O jsdom só acerta `:focus-visible` na 1ª vez: o teste fixa a resposta do navegador (teclado = true, mouse/toque = false).
let focusVisibleAnswer = true;
const realMatches = Element.prototype.matches;
beforeAll(() => {
  Element.prototype.matches = function matches(selector) {
    return selector === ":focus-visible" ? focusVisibleAnswer : realMatches.call(this, selector);
  };
});
afterAll(() => { Element.prototype.matches = realMatches; });
const RING = ["2px solid #2563EB"];
const pointer = (type, el, pointerType = "mouse") => {
  const ev = createEvent[type](el);
  Object.defineProperty(ev, "pointerType", { value: pointerType });
  fireEvent(el, ev);
};

describe("ChoiceChip: papel, largura do alvo, foco e pressionado", () => {
  it("aria-pressed só em alternância: sem `selected` não há; com `selected` (true ou false) há", () => {
    const { rerender } = render(<ChoiceChip label="Pagas: últimas 6 ▾" tone="active" onClick={() => {}} />);
    expect(screen.getByRole("button")).not.toHaveAttribute("aria-pressed");
    rerender(<ChoiceChip label="Tudo" selected={false} onClick={() => {}} />);
    expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "false");
    rerender(<ChoiceChip label="Tudo" selected onClick={() => {}} />);
    expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  });
  it("repassa aria-haspopup e aria-expanded (chip que abre painel, CP.39/CC.40)", () => {
    render(<ChoiceChip label="Últimas 6 faturas ▾" tone="active" aria-haspopup="dialog" aria-expanded={true} onClick={() => {}} />);
    const b = screen.getByRole("button");
    expect([b.getAttribute("aria-haspopup"), b.getAttribute("aria-expanded")]).toEqual(["dialog", "true"]);
  });
  it("alvo de 44 também na LARGURA, mesmo para chip de 1 dígito (\"3\")", () => {
    render(<ChoiceChip label="3" onClick={() => {}} />);
    const b = screen.getByRole("button");
    expect([b.style.minWidth, b.style.paddingLeft, b.style.paddingRight, b.style.marginLeft, b.style.marginRight]).toEqual(["44px", "6px", "6px", "-6px", "-6px"]);
    expect(b.firstChild.style.minWidth).toBe("32px");
  });
  it("anel de foco no VISUAL (não na caixa de 44), só por teclado", () => {
    render(<ChoiceChip label="Tudo" onClick={() => {}} />);
    const b = screen.getByRole("button");
    focusVisibleAnswer = false;
    b.focus();
    expect(b.firstChild.style.outline).toBe("");
    b.blur();
    focusVisibleAnswer = true;
    b.focus();
    expect([b.firstChild.style.outline, b.firstChild.style.outlineOffset, b.style.outline]).toEqual(["2px solid #2563EB", "2px", "none"]);
    b.blur();
    expect(b.firstChild.style.outline).toBe("");
  });
  it("pressionado: .82 no visual e volta", () => {
    render(<ChoiceChip label="Tudo" onClick={() => {}} />);
    const b = screen.getByRole("button");
    pointer("pointerDown", b);
    expect(b.firstChild.style.opacity).toBe("0.82");
    pointer("pointerUp", b);
    expect(b.firstChild.style.opacity).toBe("1");
  });
});
