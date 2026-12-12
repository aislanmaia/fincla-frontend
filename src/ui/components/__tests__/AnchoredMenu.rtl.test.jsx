// @vitest-environment jsdom
import React, { useRef, useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AnchoredMenu, ANCHORED_MENU_Z } from "../AnchoredMenu.jsx";

afterEach(cleanup);

function Host({ onClose = () => {}, onRowClick = () => {}, onItem = null }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const close = () => { setOpen(false); onClose(); };
  return (
    <div style={{ transform: "translateY(0)", position: "relative", zIndex: 1 }}>
      <button ref={ref} type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>gatilho</button>
      <button type="button" onClick={onRowClick}>linha</button>
      {open ? (
        <AnchoredMenu anchorRef={ref} width={200} aria-label="Opções" onClose={close}>
          <button type="button" role="menuitemradio" aria-checked="false">um</button>
          <button type="button" role="menuitemradio" aria-checked="true">dois</button>
          <button type="button" role="menuitem" onClick={() => { onItem?.(); close(); }}>tres</button>
        </AnchoredMenu>
      ) : null}
    </div>
  );
}
const openIt = async (user) => { await user.click(screen.getByRole("button", { name: "gatilho" })); return screen.getByRole("menu", { name: "Opções" }); };

describe("<AnchoredMenu>", () => {
  it("opened by a real click on the trigger it STAYS open, in a body portal, fixed above bars and below sheets", async () => {
    const user = userEvent.setup();
    const { container } = render(<Host />);
    const menu = await openIt(user);
    expect(container.contains(menu)).toBe(false);
    const layer = menu.parentElement;
    expect(layer.parentElement).toBe(document.body);
    expect(layer.style.position).toBe("fixed");
    expect(layer.style.zIndex).toBe(String(ANCHORED_MENU_Z));
    expect(ANCHORED_MENU_Z).toBeGreaterThan(40);
    expect(ANCHORED_MENU_Z).toBeLessThan(60);
    expect(screen.getByRole("button", { name: "gatilho" })).toHaveAttribute("aria-expanded", "true");
  });

  it("clamps to the right edge of the screen and scrolls inside when there is little room", async () => {
    const user = userEvent.setup();
    Object.defineProperty(window, "innerWidth", { value: 390, configurable: true });
    render(<Host />);
    const spy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function rect() {
      if (this.tagName === "BUTTON" && this.textContent === "gatilho") return { left: 340, right: 380, top: 20, bottom: 56, width: 40, height: 36 };
      if (this.parentElement === document.body && this.style.position === "fixed" && this.style.zIndex === String(ANCHORED_MENU_Z)) return { left: 0, right: 390, top: 0, bottom: 300, width: 390, height: 300 };
      return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
    });
    const menu = await openIt(user);
    spy.mockRestore();
    expect(parseInt(menu.style.left, 10)).toBe(180); // right edge aligned to the trigger (380 - 200)
    expect(parseInt(menu.style.top, 10)).toBe(62);
    expect(parseInt(menu.style.maxHeight, 10)).toBe(300 - 56 - 6 - 8);
    expect(menu.style.overflowY).toBe("auto");
    expect(menu.style.maxWidth).toBe("374px"); // never wider than the safe box minus the margins
  });

  it("focus enters on the checked item, Arrow/Home/End walk the items", async () => {
    const user = userEvent.setup();
    render(<Host />);
    await openIt(user);
    expect(screen.getByRole("menuitemradio", { name: "dois" })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "tres" })).toHaveFocus();
    await user.keyboard("{Home}");
    expect(screen.getByRole("menuitemradio", { name: "um" })).toHaveFocus();
  });

  it("Tab leaves the menu: it closes and the focus returns to the trigger", async () => {
    const user = userEvent.setup();
    render(<Host />);
    await openIt(user);
    await user.tab();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("button", { name: "gatilho" })).toHaveFocus();
  });

  it.each([
    ["Escape", async () => { fireEvent.keyDown(document, { key: "Escape" }); }],
    ["outside tap", async () => { fireEvent.click(screen.getByTestId("anchored-menu-backdrop")); }],
    ["item action", async (user) => { await user.click(screen.getByRole("menuitem", { name: "tres" })); }],
    ["rotation (width resize)", async () => { Object.defineProperty(window, "innerWidth", { value: 900, configurable: true }); fireEvent(window, new Event("resize")); }],
  ])("closing by %s returns the focus to the trigger", async (_name, act) => {
    const user = userEvent.setup();
    Object.defineProperty(window, "innerWidth", { value: 390, configurable: true });
    render(<Host />);
    await openIt(user);
    await act(user);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("button", { name: "gatilho" })).toHaveFocus();
  });

  it("the outside tap is swallowed by a transparent backdrop under the menu: it closes on click, does not leak, and pointerdown alone does not unmount it", async () => {
    const user = userEvent.setup();
    const docClick = vi.fn();
    document.addEventListener("click", docClick);
    render(<Host />);
    await openIt(user);
    const backdrop = screen.getByTestId("anchored-menu-backdrop");
    expect(backdrop.style.position).toBe("fixed");
    expect(Number(backdrop.style.zIndex)).toBe(ANCHORED_MENU_Z - 1);
    fireEvent.pointerDown(backdrop);
    expect(screen.queryByRole("menu")).not.toBeNull();
    fireEvent.click(backdrop);
    expect(screen.queryByRole("menu")).toBeNull();
    // React 17+ delegates to the root, so the document listener only sees clicks that were NOT stopped.
    expect(docClick).not.toHaveBeenCalledWith(expect.objectContaining({ target: backdrop, cancelBubble: false }));
    document.removeEventListener("click", docClick);
  });

  it("closes on USER scroll gestures (wheel, touchmove) but not on a programmatic scroll or a height-only resize", async () => {
    const user = userEvent.setup();
    Object.defineProperty(window, "innerWidth", { value: 390, configurable: true });
    render(<Host />);
    await openIt(user);
    fireEvent.scroll(document.body); // the list shrank after a density change, the browser clamped the scroll
    fireEvent(window, new Event("resize")); // on-screen keyboard went away: same width
    expect(screen.queryByRole("menu")).not.toBeNull();
    fireEvent.wheel(screen.getByTestId("anchored-menu-backdrop"));
    expect(screen.queryByRole("menu")).toBeNull();
    await openIt(user);
    fireEvent.touchMove(screen.getByTestId("anchored-menu-backdrop"));
    expect(screen.queryByRole("menu")).toBeNull();
    await openIt(user);
    fireEvent.keyDown(screen.getByRole("button", { name: "linha" }), { key: "PageDown" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("picking an in-menu action (density) does not close by itself; the caller decides", async () => {
    const user = userEvent.setup();
    const onItem = vi.fn();
    render(<Host onItem={onItem} />);
    await openIt(user);
    await user.click(screen.getByRole("menuitemradio", { name: "um" }));
    expect(screen.queryByRole("menu")).not.toBeNull();
  });
});

describe("<AnchoredMenu> — véu T.scrim e largura livre (cartões)", () => {
  const openWith = async (props) => {
    const user = userEvent.setup();
    function H() {
      const ref = useRef(null);
      const [open, setOpen] = useState(false);
      return (
        <>
          <button ref={ref} type="button" onClick={() => setOpen(true)}>gatilho</button>
          {open ? <AnchoredMenu anchorRef={ref} aria-label="Opções" onClose={() => setOpen(false)} {...props}><button type="button" role="menuitem">um</button></AnchoredMenu> : null}
        </>
      );
    }
    render(<H />);
    await user.click(screen.getByRole("button", { name: "gatilho" }));
    return { user, menu: screen.getByRole("menu", { name: "Opções" }) };
  };

  it("sem a prop nova o véu segue transparente (menus de hoje não mudam)", async () => {
    await openWith({ width: 200 });
    expect(screen.getByTestId("anchored-menu-backdrop").style.background).toBe("transparent");
  });
  it("scrim: o véu é T.scrim e continua engolindo o toque fora", async () => {
    const { user } = await openWith({ width: 300, scrim: true });
    const back = screen.getByTestId("anchored-menu-backdrop");
    expect(back.style.background).toBe("rgba(15, 15, 13, 0.35)");
    await user.click(back);
    expect(screen.queryByRole("menu")).toBeNull();
  });
  it.each([230, 300, 360])("width %i px é a largura do menu", async (w) => {
    const { menu } = await openWith({ width: w });
    expect(menu.style.width).toBe(`${w}px`);
  });
  it("Esc fecha e devolve o foco ao gatilho", async () => {
    const { user } = await openWith({ width: 300, scrim: true });
    expect(screen.getByRole("menuitem", { name: "um" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("button", { name: "gatilho" })).toHaveFocus();
  });
  it("align='left' alinha a borda esquerda do menu à esquerda do gatilho (respeitando a margem)", async () => {
    const user = userEvent.setup();
    function H() {
      const ref = useRef(null);
      const [open, setOpen] = useState(false);
      return (
        <>
          <button ref={ref} type="button" onClick={() => setOpen(true)}>gatilho</button>
          {open ? <AnchoredMenu anchorRef={ref} align="left" width={220} aria-label="Ordem" onClose={() => setOpen(false)}><button type="button" role="menuitem">Tipo</button></AnchoredMenu> : null}
        </>
      );
    }
    render(<H />);
    const spy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function rect() {
      if (this.tagName === "BUTTON" && this.textContent === "gatilho") return { left: 20, right: 160, top: 200, bottom: 244, width: 140, height: 44 };
      if (this.parentElement === document.body && this.style.position === "fixed" && this.style.zIndex === String(ANCHORED_MENU_Z)) return { left: 0, right: 390, top: 0, bottom: 844, width: 390, height: 844 };
      return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
    });
    await user.click(screen.getByRole("button", { name: "gatilho" }));
    spy.mockRestore();
    const menu = screen.getByRole("menu", { name: "Ordem" });
    expect(parseInt(menu.style.left, 10)).toBe(20);
  });
});
