// @vitest-environment jsdom
import React, { useState } from "react";
import { cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { Checkbox } from "../Checkbox.jsx";
import { smallTouchTargets } from "../../../test/touchTargets.js";

afterEach(cleanup);

function Host({ onChange = () => {}, ...props }) {
  const [checked, setChecked] = useState(false);
  return <Checkbox checked={checked} onChange={(v) => { setChecked(v); onChange(v); }} {...props} />;
}

describe("Checkbox", () => {
  it("é um checkbox com o rótulo como nome; clicar no rótulo marca", async () => {
    const onChange = vi.fn();
    render(<Host label="Uso pouco" onChange={onChange} />);
    expect(screen.getByRole("checkbox", { name: "Uso pouco" })).not.toBeChecked();
    await userEvent.click(screen.getByText("Uso pouco"));
    expect(screen.getByRole("checkbox", { name: "Uso pouco" })).toBeChecked();
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("teclado: Espaço marca e desmarca", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Host label="Uso pouco" onChange={onChange} />);
    await user.tab();
    await user.keyboard(" ");
    await user.keyboard(" ");
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([true, false]);
  });

  it("sem rótulo, o nome vem de ariaLabel", () => {
    render(<Host ariaLabel="Selecionar Mercado" size={22} />);
    expect(screen.getByRole("checkbox", { name: "Selecionar Mercado" })).toBeInTheDocument();
  });

  it("desabilitado não muda", async () => {
    const onChange = vi.fn();
    render(<Checkbox checked={false} onChange={onChange} label="Uso pouco" disabled />);
    await userEvent.click(screen.getByText("Uso pouco"));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("checkbox")).toHaveAttribute("aria-disabled", "true");
  });

  it.each([[16, "rgb(15, 15, 13)"], [22, "rgb(37, 99, 235)"]])("tamanho %i: caixa quadrada, RADIUS.sm; marcada com a cor do papel", async (size, fill) => {
    const { container } = render(<Host label="x" size={size} />);
    const box = () => container.querySelector("span[aria-hidden='true']");
    expect([box().style.width, box().style.height, box().style.borderRadius]).toEqual([`${size}px`, `${size}px`, "4px"]);
    expect(box().style.border).toContain("1.5px");
    expect(box().style.borderColor).toBe("rgb(156, 163, 175)"); // T.inkFaint, desmarcada
    await userEvent.click(screen.getByRole("checkbox"));
    expect([box().style.backgroundColor, box().style.borderColor]).toEqual([fill, fill]);
    expect(box().querySelector("svg")).not.toBeNull();
  });

  it("alvo de 44 mesmo com caixa de 16 ou 22", () => {
    render(<div><Checkbox checked={false} onChange={() => {}} label="a" size={16} /><Checkbox checked={false} onChange={() => {}} ariaLabel="b" size={22} /></div>);
    expect(smallTouchTargets(document.body)).toEqual([]);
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

describe("Checkbox: foco na caixa, pressionado, largura do alvo e ocupado", () => {
  const box = (container) => container.querySelector("span[aria-hidden='true']");
  it("anel de foco 2px T.blue offset 2 desenhado NA CAIXA, só por teclado", () => {
    const { container } = render(<Host label="x" />);
    const input = screen.getByRole("checkbox");
    focusVisibleAnswer = false;
    input.focus();
    expect(box(container).style.outline).toBe("");
    input.blur();
    focusVisibleAnswer = true;
    input.focus();
    expect([box(container).style.outline, box(container).style.outlineOffset]).toEqual(["2px solid #2563EB", "2px"]);
    input.blur();
    expect(box(container).style.outline).toBe("");
  });
  it("pressionado: .82 na caixa e volta", () => {
    const { container } = render(<Host label="x" />);
    const input = screen.getByRole("checkbox");
    pointer("pointerDown", input);
    expect(box(container).style.opacity).toBe("0.82");
    pointer("pointerUp", input);
    expect(box(container).style.opacity).toBe("1");
  });
  it("sem rótulo o alvo tem 44 também na largura (sem alargar o layout)", () => {
    const { container } = render(<Checkbox checked={false} onChange={() => {}} ariaLabel="b" size={22} />);
    const label = container.querySelector("label");
    expect([label.style.minWidth, label.style.justifyContent, label.style.marginLeft, label.style.marginRight]).toEqual(["44px", "center", "-11px", "-11px"]);
  });
  it("ocupado (aria-disabled): o foco continua nele e a mudança é ignorada, com clique e com Espaço", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Checkbox checked={false} onChange={onChange} label="Uso pouco" disabled />);
    const input = screen.getByRole("checkbox");
    expect(input).not.toBeDisabled();
    await user.tab();
    expect(input).toHaveFocus();
    await user.keyboard(" ");
    await user.click(input);
    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveFocus();
  });
});
