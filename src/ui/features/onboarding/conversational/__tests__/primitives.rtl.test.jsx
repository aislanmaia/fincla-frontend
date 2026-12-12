// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChoiceBubbles } from "../ChoiceBubbles.jsx";
import { OnboardingBackdrop, BACKDROP_CSS } from "../OnboardingBackdrop.jsx";
import { OnboardingHeader } from "../OnboardingHeader.jsx";
import { Thread } from "../Thread.jsx";

const OPTS = [
  { value: "a", label: "Opção A" },
  { value: "b", label: "Opção B" },
  { value: "c", label: "Opção C" },
];

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

function Controlled({ multiple = false, onConfirm }) {
  const [v, setV] = React.useState(multiple ? [] : null);
  const [done, setDone] = React.useState(false);
  return (
    <ChoiceBubbles
      options={OPTS}
      value={v}
      onChange={setV}
      multiple={multiple}
      confirmed={done}
      confirmLabel="Vamos lá"
      onConfirm={() => { setDone(true); onConfirm?.(v); }}
    />
  );
}

describe("ChoiceBubbles", () => {
  it("single choice: picks one and only the chosen one stays", async () => {
    render(<Controlled />);
    expect(screen.getAllByRole("button")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Opção B" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Opção A" })).toBeNull());
    expect(screen.queryByRole("button", { name: "Opção C" })).toBeNull();
    const kept = screen.getByRole("button", { name: /Opção B/ });
    expect(kept.getAttribute("aria-pressed")).toBe("true");
    expect(kept.textContent).toContain("✓");
  });

  it("multiple: toggles with aria-pressed, confirms, then keeps only the marked", async () => {
    const onConfirm = vi.fn();
    render(<Controlled multiple onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole("button", { name: "Opção A" }));
    fireEvent.click(screen.getByRole("button", { name: "Opção C" }));
    expect(screen.getByRole("button", { name: /Opção A/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Opção B" }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Vamos lá" }));
    expect(onConfirm).toHaveBeenCalledWith(["a", "c"]);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Opção B" })).toBeNull());
    expect(screen.getByRole("button", { name: /Opção A/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Opção C/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Vamos lá" })).toBeNull();
  });

  it("uses 44px targets on mobile", () => {
    render(<ChoiceBubbles options={OPTS} isMobile onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Opção A" }).style.minHeight).toMatch(/44px/);
  });
});

describe("OnboardingBackdrop", () => {
  it("is decorative: aria-hidden, no pointer events, no html/body/vh in CSS", () => {
    render(<OnboardingBackdrop isMobile={false} />);
    const el = screen.getByTestId("onboarding-backdrop");
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expect(BACKDROP_CSS).toContain("pointer-events:none");
    expect(BACKDROP_CSS).not.toMatch(/\bvh\b|\d\s?vh|html\s*\{|body\s*\{/);
    expect(el.querySelectorAll(".fincla-ob-blob")).toHaveLength(3);
  });

  it("picks the mode by viewport and variant", () => {
    const { rerender } = render(<OnboardingBackdrop isMobile variant="aurora" />);
    expect(screen.getByTestId("onboarding-backdrop").dataset.mode).toBe("aurora");
    rerender(<OnboardingBackdrop isMobile variant="blobs" />);
    expect(screen.getByTestId("onboarding-backdrop").dataset.mode).toBe("mobile-blobs");
    expect(screen.getByTestId("onboarding-backdrop").querySelectorAll(".fincla-ob-blob")).toHaveLength(2);
  });

  it("disables every animation under prefers-reduced-motion and animates only transform", () => {
    const block = BACKDROP_CSS.split("@media (prefers-reduced-motion: reduce)")[1];
    expect(block).toBeTruthy();
    for (const cls of ["fincla-ob-d1", "fincla-ob-d2", "fincla-ob-d3", "fincla-ob-m1", "fincla-ob-m2", "fincla-ob-orbit"]) {
      expect(block).toContain(`.${cls}`);
    }
    expect(block).toContain("animation:none");
    const frames = [...BACKDROP_CSS.matchAll(/@keyframes [\w-]+\{([\s\S]*?)\}\s*(?=@keyframes|\n\n|\.)/g)].map((m) => m[1]);
    expect(frames.length).toBeGreaterThan(0);
    expect(BACKDROP_CSS.replace(/transform:[^;}]*/g, "")).not.toMatch(/@keyframes[^}]*\{[^}]*(left|top|opacity|filter|width)\s*:/);
  });

  it("uses the three approved desktop cycles", () => {
    expect(BACKDROP_CSS).toMatch(/fincla-ob-d1 19s/);
    expect(BACKDROP_CSS).toMatch(/fincla-ob-d2 24s/);
    expect(BACKDROP_CSS).toMatch(/fincla-ob-d3 21s/);
  });
});

describe("OnboardingHeader", () => {
  it("step 1: no back, shows 1/8 and Pular", () => {
    const onSkip = vi.fn();
    render(<OnboardingHeader step={1} onBack={() => {}} onSkip={onSkip} />);
    expect(screen.queryByRole("button", { name: "Voltar" })).toBeNull();
    expect(screen.getByText("1/8")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Pular" }));
    expect(onSkip).toHaveBeenCalled();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("1");
  });
  it("middle step: back works, scaled on desktop and 44 on mobile", () => {
    const onBack = vi.fn();
    const { rerender } = render(<OnboardingHeader step={3} onBack={onBack} onSkip={() => {}} />);
    const back = screen.getByRole("button", { name: "Voltar" });
    expect(back.style.width).toMatch(/52/); // desktop: 52 unidades da escala (cresce com a tela)
    fireEvent.click(back);
    expect(onBack).toHaveBeenCalled();
    rerender(<OnboardingHeader step={3} onBack={onBack} onSkip={() => {}} isMobile />);
    expect(screen.getByRole("button", { name: "Voltar" }).style.width).toMatch(/44px/);
  });
  it("step 8: 'Pronto' and no Pular", () => {
    render(<OnboardingHeader step={8} onBack={() => {}} onSkip={() => {}} />);
    expect(screen.getByText("Pronto")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pular" })).toBeNull();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuetext")).toBe("Pronto");
  });
});

describe("Thread", () => {
  it("is a polite live region, scrolls to the end on key change and a gesture interrupts", () => {
    vi.stubGlobal("requestAnimationFrame", (cb) => setTimeout(() => cb(performance.now() + 1000), 0));
    vi.stubGlobal("cancelAnimationFrame", (id) => clearTimeout(id));
    const { rerender } = render(<Thread scrollKey={1}><p>oi</p></Thread>);
    const log = screen.getByRole("log");
    expect(log.getAttribute("aria-live")).toBe("polite");
    expect(log.className).toContain("fincla-scroll");
    Object.defineProperty(log, "scrollHeight", { configurable: true, value: 900 });
    Object.defineProperty(log, "clientHeight", { configurable: true, value: 300 });
    vi.useFakeTimers();
    rerender(<Thread scrollKey={2}><p>oi</p><p>mais</p></Thread>);
    act(() => { vi.runAllTimers(); });
    expect(log.scrollTop).toBe(600);
    // interrupt: a wheel gesture cancels a pending animation
    log.scrollTop = 0;
    rerender(<Thread scrollKey={3}><p>x</p></Thread>);
    fireEvent.wheel(log);
    act(() => { vi.runAllTimers(); });
    expect(log.scrollTop).toBe(0);
    vi.useRealTimers();
  });
  it("never centers on the scroll axis and never uses vh", () => {
    render(<Thread scrollKey={1}><p>oi</p></Thread>);
    const s = screen.getByRole("log").getAttribute("style");
    expect(s).not.toMatch(/vh|center/);
  });
});
