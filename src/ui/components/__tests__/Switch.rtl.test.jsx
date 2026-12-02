// @vitest-environment jsdom
import React, { useState } from "react";
import { cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { Switch } from "../Switch.jsx";
import { smallTouchTargets } from "../../../test/touchTargets.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Host({ onChange = () => {}, start = false, ...props }) {
  const [checked, setChecked] = useState(start);
  return <Switch checked={checked} onChange={(v) => { setChecked(v); onChange(v); }} ariaLabel="Uso pouco" {...props} />;
}
const knob = () => screen.getByTestId("switch-knob");
const track = () => knob().parentElement;

describe("Switch", () => {
  it('role="switch" com aria-checked e o nome dado', () => {
    render(<Host />);
    expect(screen.getByRole("switch", { name: "Uso pouco" })).toHaveAttribute("aria-checked", "false");
  });

  it("clique e teclado (Espaço/Enter) alternam", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Host onChange={onChange} />);
    await user.click(screen.getByRole("switch"));
    await user.keyboard(" ");
    await user.keyboard("{Enter}");
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([true, false, true]);
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "true");
  });

  it("desligado T.borderHov, ligado T.amber; bolinha T.surface 20 a 3 da borda", () => {
    const { rerender } = render(<Switch checked={false} onChange={() => {}} ariaLabel="x" />);
    expect(track().style.backgroundColor).toBe("rgb(209, 213, 219)");
    expect([track().style.width, track().style.height]).toEqual(["44px", "26px"]);
    expect([knob().style.width, knob().style.top, knob().style.left, knob().style.backgroundColor]).toEqual(["20px", "3px", "3px", "rgb(255, 255, 255)"]);
    expect(knob().style.transform).toBe("translateX(0px)");
    rerender(<Switch checked onChange={() => {}} ariaLabel="x" />);
    expect(track().style.backgroundColor).toBe("rgb(217, 119, 6)");
    expect(knob().style.transform).toBe("translateX(18px)"); // 44 − 20 − 2×3
  });

  it("a bolinha desliza em 150 ms ease-out; com reduzir movimento não há transição", () => {
    render(<Switch checked onChange={() => {}} ariaLabel="x" />);
    expect(knob().style.transition).toMatch(/transform 150ms cubic-bezier\(0\.23, ?1, ?0\.32, ?1\)/);
    cleanup();
    vi.stubGlobal("matchMedia", (q) => ({ matches: q.includes("prefers-reduced-motion"), media: q, addEventListener() {}, removeEventListener() {} }));
    window.matchMedia = globalThis.matchMedia;
    render(<Switch checked onChange={() => {}} ariaLabel="x" />);
    expect(knob().style.transition).toBe("none");
  });

  it("alvo de 44 com trilho de 26; desabilitado não alterna", async () => {
    const onChange = vi.fn();
    render(<Switch checked={false} onChange={onChange} ariaLabel="x" disabled />);
    expect(smallTouchTargets(document.body)).toEqual([]);
    await userEvent.click(screen.getByRole("switch"));
    expect(onChange).not.toHaveBeenCalled();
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

describe("Switch: foco no trilho, pressionado e ocupado", () => {
  it("anel de foco 2px T.blue offset 2 no TRILHO (não na caixa de 44), só por teclado", () => {
    render(<Switch checked={false} onChange={() => {}} ariaLabel="x" />);
    const b = screen.getByRole("switch");
    focusVisibleAnswer = false;
    b.focus();
    expect(track().style.outline).toBe("");
    b.blur();
    focusVisibleAnswer = true;
    b.focus();
    expect([track().style.outline, track().style.outlineOffset, b.style.outline]).toEqual(["2px solid #2563EB", "2px", "none"]);
  });
  it("pressionado: .82 no trilho e volta", () => {
    render(<Switch checked={false} onChange={() => {}} ariaLabel="x" />);
    const b = screen.getByRole("switch");
    pointer("pointerDown", b);
    expect(track().style.opacity).toBe("0.82");
    pointer("pointerUp", b);
    expect(track().style.opacity).toBe("1");
  });
  it("ocupado (aria-disabled): foco fica, não alterna e não é disabled nativo", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Switch checked={false} onChange={onChange} ariaLabel="x" disabled />);
    const b = screen.getByRole("switch");
    expect(b).toHaveAttribute("aria-disabled", "true");
    expect(b).not.toBeDisabled();
    await user.tab();
    expect(b).toHaveFocus();
    await user.keyboard(" ");
    await user.click(b);
    expect(onChange).not.toHaveBeenCalled();
  });
});
