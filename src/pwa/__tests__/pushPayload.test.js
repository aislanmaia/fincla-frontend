import { describe, expect, it, vi } from "vitest";

import { buildNotification, focusOrOpen, resolveNotificationUrl } from "../pushPayload.js";

const ORIGIN = "https://app.fincla.com";

describe("buildNotification", () => {
  it("builds the notification from a valid JSON payload", () => {
    const { title, options, badge } = buildNotification(JSON.stringify({ title: "Fatura vence amanhã", body: "Nubank: R$ 100", url: "/cards", tag: "inv-1", badge: 3 }));
    expect(title).toBe("Fatura vence amanhã");
    expect(options).toMatchObject({ body: "Nubank: R$ 100", tag: "inv-1", renotify: true, icon: "/icon-192.png", badge: "/badge-96.png", data: { url: "/cards" } });
    expect(badge).toBe(3);
  });

  it.each([null, undefined, "", "not json", "[1]", "42"])("falls back to a generic notification for %j", (raw) => {
    const { title, options, badge } = buildNotification(raw);
    expect(title).toBe("Fincla");
    expect(options.data.url).toBe("/");
    expect(options.renotify).toBe(false);
    expect(options.body).toBe("Você tem um aviso no Fincla.");
    expect(badge).toBeNull();
  });

  it("keeps badge 0 (clears) and ignores a non numeric badge", () => {
    expect(buildNotification('{"badge":0}').badge).toBe(0);
    for (const bad of ['"x"', '"3"', "true", "-1", "null", "[]"]) expect(buildNotification(`{"badge":${bad}}`).badge).toBeNull();
  });
});

describe("resolveNotificationUrl", () => {
  it("keeps same-origin paths, query and hash", () => {
    expect(resolveNotificationUrl("/cards?x=1#a", ORIGIN)).toBe("/cards?x=1#a");
    expect(resolveNotificationUrl(`${ORIGIN}/dashboard`, ORIGIN)).toBe("/dashboard");
  });
  it("sends external, invalid or missing urls to the home", () => {
    expect(resolveNotificationUrl("https://evil.example/x", ORIGIN)).toBe("/");
    expect(resolveNotificationUrl("//evil.example/x", ORIGIN)).toBe("/");
    expect(resolveNotificationUrl(undefined, ORIGIN)).toBe("/");
    expect(resolveNotificationUrl("javascript:alert(1)", ORIGIN)).toBe("/");
  });
});

describe("focusOrOpen", () => {
  const win = (over = {}) => {
    const calls = [];
    return { url: `${ORIGIN}/dashboard`, calls, focus: vi.fn(async () => { calls.push("focus"); }), navigate: vi.fn(async () => { calls.push("navigate"); return {}; }), ...over };
  };
  const clientsWith = (windows) => ({ matchAll: vi.fn().mockResolvedValue(windows), openWindow: vi.fn().mockResolvedValue(null) });

  it("focuses first, then navigates, and does not open a new window", async () => {
    const w = win();
    const clients = clientsWith([w]);
    expect(await focusOrOpen(clients, "/cards", ORIGIN)).toBe("navigated");
    expect(w.calls).toEqual(["focus", "navigate"]);
    expect(clients.openWindow).not.toHaveBeenCalled();
  });
  it("opens a window when there is no app window (other origins ignored)", async () => {
    const clients = clientsWith([win({ url: "https://other.example/x" })]);
    expect(await focusOrOpen(clients, "/cards", ORIGIN)).toBe("opened");
    expect(clients.openWindow).toHaveBeenCalledWith("/cards");
  });
  it("falls back to openWindow when navigate fails", async () => {
    const clients = clientsWith([win({ navigate: vi.fn().mockRejectedValue(new Error("x")) })]);
    expect(await focusOrOpen(clients, "/cards", ORIGIN)).toBe("opened");
    expect(clients.openWindow).toHaveBeenCalledOnce();
  });
});
