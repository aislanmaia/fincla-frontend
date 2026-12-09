// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BOTTOM_BAR_HEIGHT } from "../../ui/layouts/BottomTabBar.jsx";
import { PWA_BOTTOM_BAR_HEIGHT, UpdatePrompt } from "../UpdatePrompt.jsx";
import { createUpdateStore } from "../updateStore.js";

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
afterEach(cleanup);

function fakeStore(initial = false) {
  const store = createUpdateStore();
  store.apply = vi.fn();
  if (initial) store.setWaiting(() => {});
  return store;
}

describe("<UpdatePrompt>", () => {
  it("renders nothing while no new version is waiting", () => {
    render(<UpdatePrompt store={fakeStore(false)} />);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows a polite status when a service worker is waiting", () => {
    render(<UpdatePrompt store={fakeStore(true)} />);
    const bar = screen.getByRole("status");
    expect(bar).toHaveAttribute("aria-live", "polite");
    expect(bar).toHaveTextContent("Nova versão do Fincla disponível");
  });

  it("appears when the store flips to waiting", () => {
    const store = fakeStore(false);
    render(<UpdatePrompt store={store} />);
    act(() => store.setWaiting(() => {}));
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("Atualizar applies the update", () => {
    const store = fakeStore(true);
    render(<UpdatePrompt store={store} />);
    fireEvent.click(screen.getByRole("button", { name: "Atualizar" }));
    expect(store.apply).toHaveBeenCalledTimes(1);
  });

  it("Agora não hides it without applying", () => {
    const store = fakeStore(true);
    render(<UpdatePrompt store={store} />);
    fireEvent.click(screen.getByRole("button", { name: "Agora não" }));
    expect(screen.queryByRole("status")).toBeNull();
    expect(store.apply).not.toHaveBeenCalled();
  });

  it("a NEWER version after Agora não shows the bar again", () => {
    const store = fakeStore(true);
    render(<UpdatePrompt store={store} />);
    fireEvent.click(screen.getByRole("button", { name: "Agora não" }));
    expect(screen.queryByRole("status")).toBeNull();
    act(() => store.setWaiting(() => {}));
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("sits above the bottom bar (40) and below sheets (60)", () => {
    render(<UpdatePrompt store={fakeStore(true)} />);
    const z = Number(screen.getByRole("status").style.zIndex);
    expect(z).toBeGreaterThan(40);
    expect(z).toBeLessThan(60);
  });
});

describe("PWA_BOTTOM_BAR_HEIGHT", () => {
  it("matches the real bottom bar height", () => {
    expect(PWA_BOTTOM_BAR_HEIGHT).toBe(BOTTOM_BAR_HEIGHT);
  });
});
