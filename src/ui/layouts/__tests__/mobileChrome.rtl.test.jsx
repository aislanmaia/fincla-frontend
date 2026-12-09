// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import React, { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MobileChromeContext, resolveMobileTop, useMobileChromeStore, useMobileMenu, useMobileScroller, useMobileTop } from "../mobileChrome.js";

afterEach(cleanup);

function Probe({ chrome }) {
  return <pre data-testid="p">{JSON.stringify({ title: chrome.top?.title ?? null, back: chrome.top?.back?.label ?? null, scroller: Boolean(chrome.scroller) })}</pre>;
}
function Host({ children }) {
  const chrome = useMobileChromeStore();
  return <MobileChromeContext.Provider value={chrome.api}><Probe chrome={chrome} />{children}</MobileChromeContext.Provider>;
}
const state = () => JSON.parse(screen.getByTestId("p").textContent);

describe("mobile chrome registration", () => {
  it("useMobileTop registers the title and the back while mounted, and clears on unmount", () => {
    function Screen() { useMobileTop({ title: "Principal ••4821", back: { label: "Cartões", run: vi.fn() } }); return null; }
    const { rerender } = render(<Host><Screen /></Host>);
    expect(state()).toMatchObject({ title: "Principal ••4821", back: "Cartões" });
    rerender(<Host />);
    expect(state()).toMatchObject({ title: null, back: null });
  });

  it("the registered back runs the screen's own function (latest closure)", () => {
    const calls = [];
    function Screen({ n }) { useMobileTop({ title: "x", back: { label: "Voltar", run: () => calls.push(n) } }); return null; }
    let chromeRef;
    function Grab() { return null; }
    function Host2({ n }) {
      const chrome = useMobileChromeStore(); chromeRef = chrome;
      return <MobileChromeContext.Provider value={chrome.api}><Screen n={n} /><Grab /></MobileChromeContext.Provider>;
    }
    const { rerender } = render(<Host2 n={1} />);
    rerender(<Host2 n={2} />);
    chromeRef.top.back.run();
    expect(calls).toEqual([2]);
  });

  it("useMobileTop({ back: null, action }) registers the action and no back (the route back stays)", () => {
    const to = "/debts";
    let chromeRef;
    function Screen() { useMobileTop({ back: null, action: { label: "Cancelar", to } }); return null; }
    function Host3() {
      const chrome = useMobileChromeStore(); chromeRef = chrome;
      return <MobileChromeContext.Provider value={chrome.api}><Screen /></MobileChromeContext.Provider>;
    }
    const { unmount } = render(<Host3 />);
    expect(chromeRef.top.back).toBeNull();
    expect(chromeRef.top.action).toMatchObject({ label: "Cancelar", to });
    unmount();
  });
  it("useMobileTop keeps a label-less back that has a run, and the action's own run reads the latest closure", () => {
    const calls = [];
    let chromeRef;
    function Screen({ n }) { useMobileTop({ title: "x", back: { label: "", run: () => calls.push(`b${n}`) }, action: { label: "Cancelar", run: () => calls.push(`a${n}`) } }); return null; }
    function Host4({ n }) {
      const chrome = useMobileChromeStore(); chromeRef = chrome;
      return <MobileChromeContext.Provider value={chrome.api}><Screen n={n} /></MobileChromeContext.Provider>;
    }
    const { rerender } = render(<Host4 n={1} />);
    rerender(<Host4 n={2} />);
    chromeRef.top.back.run();
    chromeRef.top.action.run();
    expect(chromeRef.top.back.label).toBe("");
    expect(calls).toEqual(["b2", "a2"]);
  });

  it("useMobileMenu carries disabled/reason and re-registers when they change", () => {
    let chromeRef;
    function Screen({ off }) { useMobileMenu([{ key: "x", label: "Quitar", onRun: vi.fn(), disabled: off, reason: off ? "Indisponível" : undefined }]); return null; }
    function Host5({ off }) {
      const chrome = useMobileChromeStore(); chromeRef = chrome;
      return <MobileChromeContext.Provider value={chrome.api}><Screen off={off} /></MobileChromeContext.Provider>;
    }
    const { rerender } = render(<Host5 off={false} />);
    expect(chromeRef.menu[0].disabled).toBeFalsy();
    rerender(<Host5 off />);
    expect(chromeRef.menu[0]).toMatchObject({ disabled: true, reason: "Indisponível" });
  });

  it("useMobileScroller registers the element the screen scrolls in, and clears on unmount", () => {
    function Screen() { const ref = useRef(document.createElement("div")); useMobileScroller(ref); return null; }
    const { rerender } = render(<Host><Screen /></Host>);
    expect(state().scroller).toBe(true);
    rerender(<Host />);
    expect(state().scroller).toBe(false);
  });

  it("without the provider the hooks do nothing", () => {
    function Screen() { useMobileTop({ title: "x", back: { label: "y", run() {} } }); return <i data-testid="ok" />; }
    render(<Screen />);
    expect(screen.getByTestId("ok")).toBeInTheDocument();
  });
});

describe("resolveMobileTop", () => {
  const goTo = vi.fn();
  const config = { kind: "inner", title: "Fatura", back: { label: "Cartões", to: "/cards", search: { view: "new", card: "c1" } } };
  it("falls back to the route's title and back (navigating with its search)", () => {
    const top = resolveMobileTop(config, null, goTo);
    expect(top.title).toBe("Fatura");
    top.back.run();
    expect(goTo).toHaveBeenCalledWith(config.back);
  });
  it("builds the route action's run from action.to, the same way as back", () => {
    const cfg = { kind: "inner", title: "", back: { label: "", to: "/debts" }, action: { label: "Cancelar", to: "/debts", search: { a: 1 } } };
    const top = resolveMobileTop(cfg, null, goTo);
    expect(top.action.label).toBe("Cancelar");
    goTo.mockClear();
    top.action.run();
    expect(goTo).toHaveBeenCalledWith(cfg.action);
    expect(top.back.label).toBe("");
  });
  it("an action that already has a run keeps it, and no action stays absent", () => {
    const run = vi.fn();
    expect(resolveMobileTop({ ...config, action: { label: "Ok", run } }, null, goTo).action.run).toBe(run);
    expect(resolveMobileTop(config, null, goTo).action).toBeUndefined();
  });
  it("the screen's registered action (to) wins and navigates through goTo", () => {
    goTo.mockClear();
    const top = resolveMobileTop(config, { title: null, back: null, action: { label: "Cancelar", to: "/debts" } }, goTo);
    top.action.run();
    expect(goTo).toHaveBeenCalledWith({ label: "Cancelar", to: "/debts" });
    expect(top.back.label).toBe("Cartões");
  });
  it("the screen's registration wins over the route's", () => {
    const run = vi.fn();
    const top = resolveMobileTop(config, { title: "Principal ••4821", back: { label: "Fatura", run } }, goTo);
    expect(top.title).toBe("Principal ••4821");
    expect(top.back.label).toBe("Fatura");
  });
});
