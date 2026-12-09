// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { describe, expect, it, vi } from "vitest";

import { listenForNotificationNavigation } from "../notificationNavigation.js";
import { isSessionReady, markSessionEnded, markSessionReady, getSessionUserId } from "../sessionSignal.js";

const ORIGIN = "https://app.fincla.com";
const bus = () => new EventTarget();
const send = (target, data) => target.dispatchEvent(Object.assign(new Event("message"), { data }));

describe("listenForNotificationNavigation", () => {
  it("navigates on a fincla:navigate message, revalidating the url", () => {
    const target = bus();
    const navigate = vi.fn();
    listenForNotificationNavigation(target, navigate, ORIGIN);
    send(target, { type: "fincla:navigate", url: "/cards?x=1" });
    send(target, { type: "fincla:navigate", url: "https://evil.example/x" });
    send(target, { type: "other", url: "/cards" });
    send(target, null);
    expect(navigate.mock.calls).toEqual([["/cards?x=1"], ["/"]]);
  });

  it("stops listening after cleanup and survives a throwing navigate", () => {
    const target = bus();
    const navigate = vi.fn(() => { throw new Error("x"); });
    const stop = listenForNotificationNavigation(target, navigate, ORIGIN);
    send(target, { type: "fincla:navigate", url: "/a" });
    stop();
    send(target, { type: "fincla:navigate", url: "/b" });
    expect(navigate).toHaveBeenCalledOnce();
  });

  it("TanStack Router reacts to history.push without a reload", async () => {
    const root = createRootRoute();
    const cards = createRoute({ getParentRoute: () => root, path: "/cards" });
    const home = createRoute({ getParentRoute: () => root, path: "/" });
    const router = createRouter({ routeTree: root.addChildren([home, cards]), history: createMemoryHistory({ initialEntries: ["/"] }) });
    render(<RouterProvider router={router} />);
    await vi.waitFor(() => expect(router.state.status).toBe("idle"));
    router.history.push("/cards?x=1");
    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/cards"));
    expect(router.state.location.search).toEqual({ x: 1 });
  });
});

describe("sessionSignal", () => {
  it("keeps the flag and the user id until the session ends", () => {
    expect(isSessionReady()).toBe(false);
    markSessionReady("u1");
    expect(isSessionReady()).toBe(true);
    expect(getSessionUserId()).toBe("u1");
    markSessionEnded();
    expect(isSessionReady()).toBe(false);
    expect(getSessionUserId()).toBeNull();
  });
});
