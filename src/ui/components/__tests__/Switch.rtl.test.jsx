// @vitest-environment jsdom
import React, { useState } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Switch } from "../Switch.jsx";
import { smallTouchTargets } from "../../../test/touchTargets.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Host({ onChange = () => {}, start = false, ...props }) {
  const [checked, setChecked] = useState(start);
  return <Switch checked={checked} onChange={(v) => { setChecked(v); onChange(v); }} ariaLabel="Uso pouco" {...props} />;
}
const knob = () => screen.getByTestId("switch-knob");
const track = () => knob().parentElement;

describe("Switch", () => {
  it('role="switch" com aria-checked e o nome dado', () => {
    render(<Host />);
    expect(screen.getByRole("switch", { name: "Uso pouco" })).toHaveAttribute("aria-checked", "false");
  });

  it("clique e teclado (Espaço/Enter) alternam", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Host onChange={onChange} />);
    await user.click(screen.getByRole("switch"));
    await user.keyboard(" ");
    await user.keyboard("{Enter}");
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([true, false, true]);
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "true");
  });

  it("desligado T.borderHov, ligado T.amber; bolinha T.surface 20 a 3 da borda", () => {
    const { rerender } = render(<Switch checked={false} onChange={() => {}} ariaLabel="x" />);
    expect(track().style.backgroundColor).toBe("rgb(209, 213, 219)");
    expect([track().style.width, track().style.height]).toEqual(["44px", "26px"]);
    expect([knob().style.width, knob().style.top, knob().style.left, knob().style.backgroundColor]).toEqual(["20px", "3px", "3px", "rgb(255, 255, 255)"]);
    expect(knob().style.transform).toBe("translateX(0px)");
    rerender(<Switch checked onChange={() => {}} ariaLabel="x" />);
    expect(track().style.backgroundColor).toBe("rgb(217, 119, 6)");
    expect(knob().style.transform).toBe("translateX(18px)"); // 44 − 20 − 2×3
  });

  it("a bolinha desliza em 150 ms ease-out; com reduzir movimento não há transição", () => {
    render(<Switch checked onChange={() => {}} ariaLabel="x" />);
    expect(knob().style.transition).toMatch(/transform 150ms cubic-bezier\(0\.23, ?1, ?0\.32, ?1\)/);
    cleanup();
    vi.stubGlobal("matchMedia", (q) => ({ matches: q.includes("prefers-reduced-motion"), media: q, addEventListener() {}, removeEventListener() {} }));
    window.matchMedia = globalThis.matchMedia;
    render(<Switch checked onChange={() => {}} ariaLabel="x" />);
    expect(knob().style.transition).toBe("none");
  });

  it("alvo de 44 com trilho de 26; desabilitado não alterna", async () => {
    const onChange = vi.fn();
    render(<Switch checked={false} onChange={onChange} ariaLabel="x" disabled />);
    expect(smallTouchTargets(document.body)).toEqual([]);
    await userEvent.click(screen.getByRole("switch"));
    expect(onChange).not.toHaveBeenCalled();
  });
});
