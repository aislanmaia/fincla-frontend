// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MobileTopBar } from "../MobileTopBar.jsx";
import { resolveMobileTop } from "../mobileChrome.js";

afterEach(cleanup);
const inner = { kind: "inner", title: "Principal ••4821", back: { label: "Cartões", run: vi.fn() } };
const actions = [{ key: "a", label: "Exportar fatura", onRun: vi.fn() }];
const openMenu = () => fireEvent.click(screen.getByRole("button", { name: "Mais ações" }));
const menuWidth = () => Number.parseInt((screen.getByRole("menu").style.width || screen.getByRole("menu").parentElement.style.width), 10);

describe("<MobileTopBar> optional props (swatch, menuWidth)", () => {
  it("sem as props nada muda: sem quadrado e menu de 220", () => {
    render(<MobileTopBar config={inner} scrollEl={null} menuActions={actions} />);
    expect(screen.queryByTestId("top-bar-swatch")).toBeNull();
    openMenu();
    expect(menuWidth()).toBe(220);
  });

  it("com swatch e menuWidth: quadrado da cor ao lado do título e menu de 300", () => {
    render(<MobileTopBar config={{ ...inner, swatch: "#7C3AED", menuWidth: 300 }} scrollEl={null} menuActions={actions} />);
    const sw = screen.getByTestId("top-bar-swatch");
    expect(sw.style.background).toBe("rgb(124, 58, 237)");
    expect(sw.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText("Principal ••4821")).toBeInTheDocument();
    openMenu();
    expect(menuWidth()).toBe(300);
  });

  it("resolveMobileTop repassa swatch/menuWidth só quando a tela registrou", () => {
    const base = { kind: "inner", title: "Fatura", back: { label: "Cartões", to: "/cards" } };
    expect(resolveMobileTop(base, { title: "X", swatch: "#111111", menuWidth: 300 }, vi.fn())).toMatchObject({ title: "X", swatch: "#111111", menuWidth: 300 });
    const plain = resolveMobileTop(base, { title: "X" }, vi.fn());
    expect("swatch" in plain).toBe(false);
    expect("menuWidth" in plain).toBe(false);
  });
});
