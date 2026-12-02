// @vitest-environment jsdom
import React, { useState } from "react";
import { cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { SegmentedControl } from "../SegmentedControl.jsx";

afterEach(cleanup);

const OPTIONS = [{ value: "faturas", label: "Faturas" }, { value: "extrato", label: "Extrato" }, { value: "compromissos", label: "Compromissos" }];

function Host({ role = "tablist", size = "desktop", onChange = () => {} }) {
  const [value, setValue] = useState("faturas");
  return <SegmentedControl options={OPTIONS} value={value} onChange={(v) => { setValue(v); onChange(v); }} role={role} size={size} ariaLabel="Abas do cartão" />;
}

describe("SegmentedControl", () => {
  it("tablist: abas com aria-selected, só a escolhida na ordem do Tab", () => {
    render(<Host />);
    expect(screen.getByRole("tablist", { name: "Abas do cartão" })).toBeInTheDocument();
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => [t.textContent, t.getAttribute("aria-selected"), t.tabIndex])).toEqual([["Faturas", "true", 0], ["Extrato", "false", -1], ["Compromissos", "false", -1]]);
  });

  it("group: botões com aria-pressed", () => {
    render(<Host role="group" />);
    expect(screen.getByRole("group", { name: "Abas do cartão" })).toBeInTheDocument();
    expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "false", "false"]);
  });

  it.each(["tablist", "group"])("%s: → e ← movem foco e escolha, com volta; Home/End vão às pontas", async (role) => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Host role={role} onChange={onChange} />);
    const items = () => screen.getAllByRole(role === "tablist" ? "tab" : "button");
    items()[0].focus();
    await user.keyboard("{ArrowRight}");
    expect(items()[1]).toHaveFocus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(items()[0]).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(items()[2]).toHaveFocus();
    await user.keyboard("{Home}");
    expect(items()[0]).toHaveFocus();
    await user.keyboard("{End}");
    expect(items()[2]).toHaveFocus();
    expect(onChange.mock.calls.map((c) => c[0])).toEqual(["extrato", "compromissos", "faturas", "compromissos", "faturas", "compromissos"]);
  });

  it("clique escolhe", async () => {
    const onChange = vi.fn();
    render(<Host onChange={onChange} />);
    await userEvent.click(screen.getByRole("tab", { name: "Compromissos" }));
    expect(onChange).toHaveBeenCalledWith("compromissos");
  });

  it("a opção escolhida é T.surface + T.ink + sombra T.sm; as outras T.inkLight sem fundo", () => {
    render(<Host />);
    const [on, off] = screen.getAllByRole("tab");
    expect([on.style.background, on.style.color]).toEqual(["rgb(255, 255, 255)", "rgb(15, 15, 13)"]);
    expect(on.style.boxShadow).not.toBe("none");
    expect(off.style.color).toBe("rgb(75, 85, 99)");
    expect(off.style.background).toBe("transparent");
  });

  it("celular: trilho de 44 em toda a largura (opção 36 + pad 4); computador: opção de 32", () => {
    const { rerender } = render(<Host size="mobile" />);
    const track = screen.getByRole("tablist");
    expect([track.style.minHeight, track.style.width, track.style.padding]).toEqual(["44px", "100%", "4px"]);
    expect(screen.getAllByRole("tab")[0].style.height).toBe("36px");
    rerender(<Host size="desktop" />);
    expect(screen.getAllByRole("tab")[0].style.height).toBe("32px");
  });

  it("value que não existe = nenhuma escolhida, mas a 1ª opção continua alcançável pelo Tab", () => {
    render(<SegmentedControl options={OPTIONS} value="nada" onChange={() => {}} ariaLabel="x" role="tablist" />);
    expect(screen.getAllByRole("tab").map((t) => [t.getAttribute("aria-selected"), t.tabIndex])).toEqual([["false", 0], ["false", -1], ["false", -1]]);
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

describe("SegmentedControl: colunas, foco e pressionado", () => {
  it("`columns` define as colunas do trilho (MC.11: 0.8fr 0.8fr 1.2fr)", () => {
    render(<SegmentedControl options={OPTIONS} value="faturas" onChange={() => {}} ariaLabel="x" size="mobile" columns="0.8fr 0.8fr 1.2fr" />);
    expect(screen.getByRole("group").style.gridTemplateColumns).toBe("0.8fr 0.8fr 1.2fr");
  });
  it("sem `columns` as colunas são iguais (mobile)", () => {
    render(<SegmentedControl options={OPTIONS} value="faturas" onChange={() => {}} ariaLabel="x" size="mobile" />);
    expect(screen.getByRole("group").style.gridAutoColumns).toBe("1fr");
  });
  it("anel de foco 2px T.blue offset 2 na opção, só por teclado", () => {
    render(<SegmentedControl options={OPTIONS} value="faturas" onChange={() => {}} ariaLabel="x" />);
    const opt = screen.getAllByRole("button")[0];
    focusVisibleAnswer = false;
    opt.focus();
    expect(opt.style.outline).toBe("");
    opt.blur();
    focusVisibleAnswer = true;
    opt.focus();
    expect([opt.style.outline, opt.style.outlineOffset]).toEqual(["2px solid #2563EB", "2px"]);
  });
  it("pressionado: .82 e volta", () => {
    render(<SegmentedControl options={OPTIONS} value="faturas" onChange={() => {}} ariaLabel="x" />);
    const opt = screen.getAllByRole("button")[1];
    pointer("pointerDown", opt);
    expect(opt.style.opacity).toBe("0.82");
    pointer("pointerUp", opt);
    expect(opt.style.opacity).toBe("1");
  });
});
