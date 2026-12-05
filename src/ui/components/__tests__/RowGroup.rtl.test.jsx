// @vitest-environment jsdom
import React from "react";
import { cleanup, createEvent, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ListRow, RowGroup } from "../RowGroup.jsx";
import { smallTouchTargets } from "../../../test/touchTargets.js";

afterEach(cleanup);

describe("RowGroup", () => {
  it("região nomeada pelo título, com o aside à direita e as linhas na ordem", () => {
    render(
      <RowGroup title="Por categoria" aside={<span>6 categorias</span>}>
        <ListRow name="Mercado" value="R$ 100,00" />
        <ListRow name="Lazer" value="R$ 50,00" />
      </RowGroup>,
    );
    const region = screen.getByRole("region", { name: "Por categoria" });
    expect(within(region).getByText("6 categorias")).toBeInTheDocument();
    expect(within(region).getAllByText(/Mercado|Lazer/).map((e) => e.textContent)).toEqual(["Mercado", "Lazer"]);
  });
});

describe("ListRow", () => {
  it("altura mínima 44 (como botão ou como linha)", () => {
    render(<div><ListRow name="a" onPress={() => {}} /><ListRow name="b" /></div>);
    expect([...document.querySelectorAll("[data-row]")].map((el) => [el.tagName, el.style.minHeight])).toEqual([["BUTTON", "44px"], ["DIV", "44px"]]);
    expect(smallTouchTargets(document.body)).toEqual([]);
  });

  it("nome 14/600, meta 12/400 T.inkLight, valor simples 14/400 T.inkLight (hierarquia do celular)", () => {
    render(<ListRow name="Mercado" meta="25/11" value="R$ 216,30" />);
    const [name, meta, value] = ["Mercado", "25/11", "R$ 216,30"].map((t) => screen.getByText(t));
    expect([name.style.fontSize, name.style.fontWeight]).toEqual(["14px", "600"]);
    expect([meta.style.fontSize, meta.style.color]).toEqual(["12px", "rgb(75, 85, 99)"]);
    expect([value.style.fontSize, value.style.fontWeight, value.style.color]).toEqual(["14px", "400", "rgb(75, 85, 99)"]);
  });

  it("valor ausente não vira zero: sem a prop não há coluna; null mostra —", () => {
    const { rerender } = render(<ListRow name="a" />);
    expect(screen.queryByText("—")).toBeNull();
    rerender(<ListRow name="a" value={null} />);
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.queryByText(/0/)).toBeNull();
  });

  it("onPress faz a linha inteira um botão; o chevron › fica em T.inkFaint", async () => {
    const onPress = vi.fn();
    render(<ListRow name="Lazer" onPress={onPress} chevron />);
    await userEvent.click(screen.getByRole("button", { name: /Lazer/ }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByText("›").style.color).toBe("rgb(156, 163, 175)");
  });

  it("sem onPress não é botão", () => {
    render(<ListRow name="Lazer" />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("nome longo corta com reticências sem empurrar o valor", () => {
    render(<ListRow name="Educação e cursos profissionais muito longos" value="R$ 1,00" />);
    const name = screen.getByText(/Educação/);
    expect([name.style.overflow, name.style.textOverflow, name.style.whiteSpace]).toEqual(["hidden", "ellipsis", "nowrap"]);
    expect(screen.getByText("R$ 1,00").style.whiteSpace).toBe("nowrap");
  });

  it("badge aparece ao lado do nome", () => {
    render(<ListRow name="Netflix" badge="+R$ 5,00" />);
    expect(screen.getByText("+R$ 5,00")).toBeInTheDocument();
  });

  it("progress (0–1) desenha trilho e preenchimento de 4 de altura, sem animação", () => {
    const { container } = render(<ListRow name="Notebook" progress={0.3} />);
    const bar = container.querySelector("[role='progressbar']");
    expect(bar).toHaveAttribute("aria-valuenow", "30");
    const track = bar.firstChild;
    const fill = track.firstChild;
    expect([track.style.height, fill.style.width, fill.style.animation]).toEqual(["4px", "30%", ""]);
  });

  it("sem progress não há barra", () => {
    const { container } = render(<ListRow name="Notebook" />);
    expect(container.querySelector("[role='progressbar']")).toBeNull();
  });
});

let focusVisibleAnswer = true;
const realMatches = Element.prototype.matches;
beforeAll(() => {
  Element.prototype.matches = function matches(selector) {
    return selector === ":focus-visible" ? focusVisibleAnswer : realMatches.call(this, selector);
  };
});
afterAll(() => { Element.prototype.matches = realMatches; });
const pointer = (type, el) => {
  const ev = createEvent[type](el);
  Object.defineProperty(ev, "pointerType", { value: "mouse" });
  fireEvent(el, ev);
};

describe("RowGroup = caixa CC.11 e ListRow = CC.13/FC.07", () => {
  const group = () => screen.getByRole("region", { name: "Por categoria" });
  it("caixa T.surface, borda 1 T.border, RADIUS.card 16, overflow hidden", () => {
    render(<RowGroup title="Por categoria"><ListRow name="a" /></RowGroup>);
    const box = group();
    expect([box.style.backgroundColor, box.style.border, box.style.borderRadius, box.style.overflow]).toEqual(["rgb(255, 255, 255)", "1px solid rgb(226, 229, 234)", "16px", "hidden"]);
  });
  it("cabeçalho com pad 12 14 6, sem margem sob ele", () => {
    render(<RowGroup title="Por categoria"><ListRow name="a" /></RowGroup>);
    const head = screen.getByRole("heading", { name: "Por categoria" }).parentElement;
    expect([head.style.padding, head.style.marginBottom]).toEqual(["12px 14px 6px", ""]);
  });
  it("linha: pad 6 14, gap 10, mínimo 44; divisória superior T.grayLight em todas menos a 1ª", () => {
    render(<RowGroup title="Por categoria"><ListRow name="a" /><ListRow name="b" /><ListRow name="c" onPress={() => {}} /></RowGroup>);
    const rows = [...document.querySelectorAll("[data-row]")];
    expect(rows.map((r) => [r.style.padding, r.style.gap, r.style.minHeight])).toEqual(Array(3).fill(["6px 14px", "10px", "44px"]));
    expect(rows[0].style.borderTop).not.toMatch(/1px/);
    expect(rows.slice(1).map((r) => r.style.borderTop)).toEqual(Array(2).fill("1px solid rgb(243, 244, 246)"));
  });
  it("chevron › tem 18", () => {
    render(<ListRow name="a" onPress={() => {}} chevron />);
    expect(screen.getByText("›").style.fontSize).toBe("18px");
  });
  it("hover T.surfaceHov só quando a linha é botão; pressionado .82; foco outline 2px T.blue offset -2 só por teclado", () => {
    render(<ListRow name="a" onPress={() => {}} />);
    const row = screen.getByRole("button");
    fireEvent.mouseEnter(row);
    expect(row.style.backgroundColor).toBe("rgb(249, 250, 251)");
    fireEvent.mouseLeave(row);
    expect(row.style.backgroundColor).toBe("transparent");
    pointer("pointerDown", row);
    expect(row.style.opacity).toBe("0.82");
    pointer("pointerUp", row);
    expect(row.style.opacity).toBe("1");
    focusVisibleAnswer = false;
    row.focus();
    expect(row.style.outline).toBe("");
    row.blur();
    focusVisibleAnswer = true;
    row.focus();
    expect([row.style.outline, row.style.outlineOffset]).toEqual(["2px solid #2563EB", "-2px"]);
    row.blur();
    expect(row.style.outline).toBe("");
  });
  it("linha que não é botão não tem hover", () => {
    render(<ListRow name="a" />);
    const row = document.querySelector("[data-row]");
    fireEvent.mouseEnter(row);
    expect(row.style.backgroundColor).toBe("transparent");
  });
  it("valueKind=money: valor 14/600 T.ink (dinheiro principal da linha, board .v)", () => {
    render(<ListRow name="a" value="R$ 10,00" valueKind="money" />);
    const v = screen.getByText("R$ 10,00");
    expect([v.style.fontSize, v.style.fontWeight, v.style.color]).toEqual(["14px", "600", "rgb(15, 15, 13)"]);
  });
  it("name que não é texto: o botão leva aria-label", () => {
    render(<ListRow name={<b>Loja</b>} ariaLabel="Loja, R$ 1,00" onPress={() => {}} />);
    expect(screen.getByRole("button", { name: "Loja, R$ 1,00" })).toBeInTheDocument();
  });
  it("swatchColor desenha o quadradinho na cor; sem a prop não há", () => {
    const { rerender } = render(<ListRow name="a" swatchColor="#7C3AED" />);
    expect(document.querySelector("[data-swatch]").style.backgroundColor).toBe("rgb(124, 58, 237)");
    rerender(<ListRow name="a" />);
    expect(document.querySelector("[data-swatch]")).toBeNull();
  });
  it("selected: fundo tint da cor e aria-pressed; sem selected não há aria-pressed", () => {
    const { rerender } = render(<ListRow name="a" swatchColor="#7C3AED" selected onPress={() => {}} />);
    const row = screen.getByRole("button");
    expect(row).toHaveAttribute("aria-pressed", "true");
    expect(row.style.backgroundColor).not.toBe("transparent");
    rerender(<ListRow name="a" swatchColor="#7C3AED" onPress={() => {}} />);
    expect(screen.getByRole("button")).not.toHaveAttribute("aria-pressed");
  });
});

describe("ListRow selecionada (EC.14)", () => {
  it("com selected o valor simples vai em T.ink; sem selected segue T.inkLight", () => {
    const { rerender } = render(<ListRow name="a" value="R$ 10,00" swatchColor="#7C3AED" selected onPress={() => {}} />);
    expect(screen.getByText("R$ 10,00").style.color).toBe("rgb(15, 15, 13)");
    rerender(<ListRow name="a" value="R$ 10,00" swatchColor="#7C3AED" selected={false} onPress={() => {}} />);
    expect(screen.getByText("R$ 10,00").style.color).toBe("rgb(75, 85, 99)");
  });
});

