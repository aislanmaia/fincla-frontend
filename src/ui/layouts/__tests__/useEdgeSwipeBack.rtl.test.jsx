// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useEdgeSwipeBack } from "../useEdgeSwipeBack.js";

afterEach(cleanup);

function Probe({ onBack, enabled = true }) {
  useEdgeSwipeBack(onBack, enabled);
  return <div data-testid="x" />;
}
const t = (x, y) => ({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] });

describe("useEdgeSwipeBack", () => {
  it("a swipe that starts at the left edge and goes right goes back", () => {
    const onBack = vi.fn();
    render(<Probe onBack={onBack} />);
    fireEvent.touchStart(document, t(8, 300));
    fireEvent.touchMove(document, t(90, 310));
    fireEvent.touchEnd(document, t(90, 310));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("does not trigger when it starts away from the edge, goes mostly vertical, or is too short", () => {
    const onBack = vi.fn();
    render(<Probe onBack={onBack} />);
    for (const [from, to] of [[[120, 300], [220, 300]], [[8, 300], [60, 500]], [[8, 300], [30, 300]]]) {
      fireEvent.touchStart(document, t(...from));
      fireEvent.touchMove(document, t(...to));
      fireEvent.touchEnd(document, t(...to));
    }
    expect(onBack).not.toHaveBeenCalled();
  });

  it("a cancelled touch (the system took the gesture) only discards it: no navigation", () => {
    const onBack = vi.fn();
    render(<Probe onBack={onBack} />);
    fireEvent.touchStart(document, t(8, 300));
    fireEvent.touchMove(document, t(120, 300));
    fireEvent.touchCancel(document, t(120, 300));
    expect(onBack).not.toHaveBeenCalled();
    // e o gesto seguinte, completo, ainda funciona
    fireEvent.touchStart(document, t(8, 300));
    fireEvent.touchMove(document, t(120, 300));
    fireEvent.touchEnd(document, t(120, 300));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("ignores a swipe that starts inside a horizontally scrolling element", () => {
    const onBack = vi.fn();
    const { container } = render(<><Probe onBack={onBack} /><div data-testid="strip" style={{ overflowX: "auto" }}><i data-testid="cell" /></div></>);
    const strip = screen.getByTestId("strip");
    Object.defineProperty(strip, "scrollWidth", { value: 900, configurable: true });
    Object.defineProperty(strip, "clientWidth", { value: 300, configurable: true });
    const cell = screen.getByTestId("cell");
    fireEvent.touchStart(cell, t(8, 300));
    fireEvent.touchMove(cell, t(120, 300));
    fireEvent.touchEnd(cell, t(120, 300));
    expect(onBack).not.toHaveBeenCalled();
    void container;
  });

  it("ignores a swipe that starts inside a dialog (sheets have their own gestures)", () => {
    const onBack = vi.fn();
    render(<><Probe onBack={onBack} /><div role="dialog"><i data-testid="inside" /></div></>);
    const inside = screen.getByTestId("inside");
    fireEvent.touchStart(inside, t(8, 300));
    fireEvent.touchMove(inside, t(120, 300));
    fireEvent.touchEnd(inside, t(120, 300));
    expect(onBack).not.toHaveBeenCalled();
  });

  it("does nothing when disabled", () => {
    const onBack = vi.fn();
    render(<Probe onBack={onBack} enabled={false} />);
    fireEvent.touchStart(document, t(8, 300));
    fireEvent.touchMove(document, t(120, 300));
    fireEvent.touchEnd(document, t(120, 300));
    expect(onBack).not.toHaveBeenCalled();
  });
});
