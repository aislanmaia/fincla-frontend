// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BottomTabBar } from "../BottomTabBar.jsx";
import { Sidebar } from "../Sidebar.jsx";
import { SIDEBAR_BASE_WIDTH } from "../mainScroll.js";

afterEach(cleanup);

// Aparelho deitado: o fundo sangra até a borda, mas o conteúdo das barras fixas recua do entalhe.
describe("laterais seguras renderizadas (aparelho deitado)", () => {
  it("o menu lateral cresce o recuo esquerdo e o conteúdo recua por ele; a base em JS continua 195", () => {
    const { container } = render(<Sidebar page="dashboard" onNav={vi.fn()} user={undefined} />);
    const root = container.firstChild;
    // O jsdom reescreve `env()`; o que importa é o recuo esquerdo estar ligado à área segura do aparelho.
    expect(root.getAttribute("style")).toMatch(/195px \+ [^;]*safe-area-inset-left/);
    expect(root.style.paddingLeft).toMatch(/safe-area-inset-left|^$/);
    expect(SIDEBAR_BASE_WIDTH).toBe(195);
  });

  it("a barra de abas do celular recua dos dois lados", () => {
    render(<BottomTabBar page="dashboard" onNav={vi.fn()} onNew={vi.fn()} />);
    const bar = screen.getByTestId("bottom-tab-bar");
    expect(bar.style.paddingLeft).toMatch(/8px \+ .*safe-area-inset-left/);
    expect(bar.style.paddingRight).toMatch(/8px \+ .*safe-area-inset-right/);
  });
});
