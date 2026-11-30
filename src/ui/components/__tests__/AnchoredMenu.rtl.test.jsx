// @vitest-environment jsdom
import React, { useRef, useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AnchoredMenu, ANCHORED_MENU_Z } from "../AnchoredMenu.jsx";

afterEach(cleanup);

function Host({ onClose = () => {} }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(true);
  return (
    <div style={{ transform: "translateY(0)", position: "relative", zIndex: 1 }}>
      <button ref={ref} type="button">gatilho</button>
      {open ? (
        <AnchoredMenu anchorRef={ref} width={200} aria-label="Opções" onClose={() => { setOpen(false); onClose(); }}>
          <div data-testid="scroller" style={{ overflowY: "auto" }}><button type="button" role="menuitem">item</button></div>
        </AnchoredMenu>
      ) : null}
    </div>
  );
}

describe("<AnchoredMenu>", () => {
  it("renders in a portal on body (outside the stacking context of the screen), fixed, above bars and below sheets", () => {
    const { container } = render(<Host />);
    const menu = screen.getByRole("menu", { name: "Opções" });
    expect(container.contains(menu)).toBe(false);
    expect(menu.parentElement).toBe(document.body);
    expect(menu.style.position).toBe("fixed");
    expect(ANCHORED_MENU_Z).toBeGreaterThan(40); // bottom tab bar
    expect(ANCHORED_MENU_Z).toBeLessThan(60); // sheets and drawers
    expect(menu.style.zIndex).toBe(String(ANCHORED_MENU_Z));
  });

  it("closes on page scroll (native-menu behaviour), but not when the menu itself scrolls", () => {
    const onClose = vi.fn();
    render(<Host onClose={onClose} />);
    fireEvent.scroll(screen.getByTestId("scroller"));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.scroll(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("closes on outside press, Escape and resize; a press on the trigger or inside is ignored", () => {
    const onClose = vi.fn();
    render(<Host onClose={onClose} />);
    fireEvent.pointerDown(screen.getByRole("menuitem"));
    fireEvent.pointerDown(screen.getByText("gatilho"));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    cleanup();
    const again = vi.fn();
    render(<Host onClose={again} />);
    fireEvent.pointerDown(document.body);
    expect(again).toHaveBeenCalledTimes(1);
    cleanup();
    const third = vi.fn();
    render(<Host onClose={third} />);
    fireEvent(window, new Event("resize"));
    expect(third).toHaveBeenCalledTimes(1);
  });
});
