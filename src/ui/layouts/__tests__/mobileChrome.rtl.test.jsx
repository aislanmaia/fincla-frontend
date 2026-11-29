// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import React, { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MobileChromeContext, resolveMobileTop, useMobileChromeStore, useMobileScroller, useMobileTop } from "../mobileChrome.js";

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
  it("the screen's registration wins over the route's", () => {
    const run = vi.fn();
    const top = resolveMobileTop(config, { title: "Principal ••4821", back: { label: "Fatura", run } }, goTo);
    expect(top.title).toBe("Principal ••4821");
    expect(top.back.label).toBe("Fatura");
  });
});
