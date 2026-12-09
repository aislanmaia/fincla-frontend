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

describe("<MobileTopBar> disabled menu items (D79)", () => {
  const onRun = vi.fn();
  const items = [
    { key: "ok", label: "Editar", onRun },
    { key: "off", label: "Pagamento extra", onRun, disabled: true, reason: "Indisponível enquanto a conta desta dívida não for refeita." },
    { key: "off2", label: "Quitar", onRun, disabled: true },
  ];
  it("a disabled item is greyed, not clickable, and shows the reason as a second line", () => {
    onRun.mockClear();
    render(<MobileTopBar config={inner} scrollEl={null} menuActions={items} />);
    openMenu();
    const off = screen.getByRole("menuitem", { name: /Pagamento extra/ });
    expect(off).toBeDisabled();
    expect(off).toHaveAttribute("aria-disabled", "true");
    expect(off.textContent).toContain("Indisponível enquanto a conta desta dívida não for refeita.");
    fireEvent.click(off);
    expect(onRun).not.toHaveBeenCalled();
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Quitar" })).toBeDisabled();
  });
  it("an enabled item still runs and closes the menu; no reason line without disabled", () => {
    onRun.mockClear();
    render(<MobileTopBar config={inner} scrollEl={null} menuActions={[{ ...items[0], reason: "ignored" }, items[1]]} />);
    openMenu();
    const ok = screen.getByRole("menuitem", { name: "Editar" });
    expect(ok).not.toBeDisabled();
    expect(ok.textContent).toBe("Editar");
    fireEvent.click(ok);
    expect(onRun).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
