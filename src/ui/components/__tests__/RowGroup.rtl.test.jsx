// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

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
