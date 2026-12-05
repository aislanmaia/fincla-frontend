// @vitest-environment jsdom
import React, { useRef } from "react";
import { cleanup, createEvent, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { AnchoredMenu } from "../AnchoredMenu.jsx";
import { MenuItem, MenuSection } from "../MenuSection.jsx";
import { smallTouchTargets } from "../../../test/touchTargets.js";

afterEach(cleanup);

describe("MenuSection / MenuItem", () => {
  it("a seção é um grupo nomeado pelo título, com os itens na ordem recebida", () => {
    render(
      <div role="menu">
        <MenuSection title="Fatura de novembro · Aberta">
          <MenuItem label="Marcar como paga" onSelect={() => {}} />
          <MenuItem label="Exportar fatura" onSelect={() => {}} />
        </MenuSection>
      </div>,
    );
    const group = screen.getByRole("group", { name: "Fatura de novembro · Aberta" });
    expect(within(group).getAllByRole("menuitem").map((el) => el.textContent)).toEqual(["Marcar como paga", "Exportar fatura"]);
  });

  it("o cabeçalho mede exatamente 28: pad 10 14 4 + linha de 14 (FC.15, JN.20)", () => {
    render(<MenuSection title="Cartão"><MenuItem label="x" onSelect={() => {}} /></MenuSection>);
    const head = screen.getByText("Cartão");
    expect([head.style.paddingTop, head.style.paddingBottom, head.style.lineHeight, head.style.boxSizing]).toEqual(["10px", "4px", "14px", "border-box"]);
  });

  it("o cabeçalho usa o estilo tableHead em T.inkGhost", () => {
    render(<MenuSection title="Cartão"><MenuItem label="x" onSelect={() => {}} /></MenuSection>);
    const head = screen.getByText("Cartão");
    expect(head.style.textTransform).toBe("uppercase");
    expect(head.style.fontSize).toBe("11px");
    expect(head.style.color).toBe("rgb(100, 110, 124)");
  });

  it("o item chama onSelect, tem alvo de 44 e cor T.ink; tone=danger usa T.redDeep", async () => {
    const onSelect = vi.fn();
    render(<div><MenuItem label="Conferir" onSelect={onSelect} /><MenuItem label="Arquivar" tone="danger" onSelect={() => {}} /></div>);
    await userEvent.click(screen.getByRole("menuitem", { name: "Conferir" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("menuitem", { name: "Conferir" }).style.color).toBe("rgb(15, 15, 13)");
    expect(screen.getByRole("menuitem", { name: "Arquivar" }).style.color).toBe("rgb(185, 28, 28)");
    expect(smallTouchTargets(document.body)).toEqual([]);
  });

  it("badge aparece só quando informado (e 0 não some)", () => {
    const { rerender } = render(<MenuItem label="Insights" onSelect={() => {}} />);
    expect(screen.getByRole("menuitem").textContent).toBe("Insights");
    rerender(<MenuItem label="Insights" badge={0} onSelect={() => {}} />);
    expect(screen.getByRole("menuitem").textContent).toBe("Insights0");
  });

  it("`mobile` usa o texto 15/400 da folha; o padrão é 14/400", () => {
    const { rerender } = render(<MenuItem label="a" onSelect={() => {}} />);
    expect(screen.getByRole("menuitem").style.fontSize).toBe("14px");
    rerender(<MenuItem label="a" mobile onSelect={() => {}} />);
    expect(screen.getByRole("menuitem").style.fontSize).toBe("15px");
  });

  it("dentro do AnchoredMenu: o foco entra no primeiro item e as setas percorrem", async () => {
    function Host() {
      const ref = useRef(null);
      return (
        <>
          <button ref={ref} type="button">gatilho</button>
          <AnchoredMenu anchorRef={ref} width={300} aria-label="Ajustes" onClose={() => {}}>
            <MenuSection title="A"><MenuItem label="um" onSelect={() => {}} /><MenuItem label="dois" onSelect={() => {}} /></MenuSection>
            <MenuSection title="B"><MenuItem label="tres" onSelect={() => {}} /></MenuSection>
          </AnchoredMenu>
        </>
      );
    }
    const user = userEvent.setup();
    render(<Host />);
    expect(screen.getByRole("menuitem", { name: "um" })).toHaveFocus();
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "tres" })).toHaveFocus();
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

describe("MenuItem mobile (FC.15), foco e pressionado", () => {
  it("mobile: item de 44 + 1 de borda (45 no total) com borda superior 1 T.grayLight e sem gap entre itens", () => {
    render(<MenuSection title="A" mobile><MenuItem label="um" mobile onSelect={() => {}} /><MenuItem label="dois" mobile onSelect={() => {}} /></MenuSection>);
    const item = screen.getByRole("menuitem", { name: "um" });
    expect([item.style.minHeight, item.style.borderTop, item.style.borderRadius]).toEqual(["45px", "1px solid rgb(243, 244, 246)", "0px"]);
    expect(item.parentElement.style.gap).toBe("0px");
  });
  it("computador: sem borda superior, raio option e gap 2 entre itens", () => {
    render(<MenuSection title="A"><MenuItem label="um" onSelect={() => {}} /></MenuSection>);
    const item = screen.getByRole("menuitem");
    expect(item.style.borderTop).not.toMatch(/1px/);
    expect([item.style.borderRadius, item.parentElement.style.gap]).toEqual(["8px", "2px"]);
  });
  it("anel de foco 2px T.blue, offset -2 (linha inteira), só por teclado", () => {
    render(<MenuItem label="um" onSelect={() => {}} />);
    const item = screen.getByRole("menuitem");
    focusVisibleAnswer = false;
    item.focus();
    expect(item.style.outline).toBe("");
    item.blur();
    focusVisibleAnswer = true;
    item.focus();
    expect([item.style.outline, item.style.outlineOffset]).toEqual(["2px solid #2563EB", "-2px"]);
    item.blur();
    expect(item.style.outline).toBe("");
  });
  it("pressionado: opacidade .82 e volta ao soltar", () => {
    render(<MenuItem label="um" onSelect={() => {}} />);
    const item = screen.getByRole("menuitem");
    pointer("pointerDown", item);
    expect(item.style.opacity).toBe("0.82");
    pointer("pointerUp", item);
    expect(item.style.opacity).toBe("1");
  });
});
