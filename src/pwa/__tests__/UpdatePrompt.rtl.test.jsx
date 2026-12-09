// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { UpdatePrompt } from "../UpdatePrompt.jsx";

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
afterEach(cleanup);

function fakeStore(initial = false) {
  let waiting = initial;
  const listeners = new Set();
  return {
    subscribe: (l) => { listeners.add(l); return () => listeners.delete(l); },
    getSnapshot: () => waiting,
    apply: vi.fn(),
    setWaiting(v) { waiting = v; listeners.forEach((l) => l()); },
  };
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
    act(() => store.setWaiting(true));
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
});
