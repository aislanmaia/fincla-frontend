import { describe, expect, it, vi } from "vitest";

import { createSyncThrottle, getPushSupport, subscribe, syncOnStart, teardownPushOnLogout, unsubscribe, urlBase64ToUint8Array } from "../push.js";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
const full = { userAgent: ANDROID, hasServiceWorker: true, hasPushManager: true, hasNotification: true, permission: "default" };

function makeDeps({ env = full, config = { enabled: true, vapid_public_key: "AQAB" }, existing = null, permission = "granted" } = {}) {
  const created = { endpoint: "https://push.example/1", toJSON: () => ({ keys: { p256dh: "P", auth: "A" } }), unsubscribe: vi.fn().mockResolvedValue(true) };
  const pushManager = { getSubscription: vi.fn().mockResolvedValue(existing), subscribe: vi.fn().mockResolvedValue(created) };
  const api = {
    getPushConfig: vi.fn().mockResolvedValue(config),
    registerPushSubscription: vi.fn().mockResolvedValue({ id: "1" }),
    removePushSubscription: vi.fn().mockResolvedValue(undefined),
    getPushBadge: vi.fn().mockResolvedValue({ count: 2 }),
  };
  return { env, api, pushManager, created, requestPermission: vi.fn().mockResolvedValue(permission), getRegistration: async () => ({ pushManager }), setBadge: vi.fn().mockResolvedValue(undefined), getToken: () => "tok" };
}

describe("getPushSupport", () => {
  it("is available with everything present", () => expect(getPushSupport(full)).toBe("available"));
  it("is unsupported without PushManager, service worker or Notification", () => {
    expect(getPushSupport({ ...full, hasPushManager: false })).toBe("unsupported");
    expect(getPushSupport({ ...full, hasServiceWorker: false })).toBe("unsupported");
    expect(getPushSupport({ ...full, hasNotification: false })).toBe("unsupported");
    expect(getPushSupport({})).toBe("unsupported");
  });
  it("is denied when the permission was denied", () => expect(getPushSupport({ ...full, permission: "denied" })).toBe("denied"));
  it("needs install on iPhone outside the home screen app, even without PushManager", () => {
    expect(getPushSupport({ ...full, userAgent: IPHONE, hasPushManager: false })).toBe("ios-needs-install");
  });
  it("is available on iPhone once installed", () => {
    expect(getPushSupport({ ...full, userAgent: IPHONE, navStandalone: true })).toBe("available");
    expect(getPushSupport({ ...full, userAgent: IPHONE, displayModeStandalone: true, permission: "denied" })).toBe("denied");
  });
});

describe("urlBase64ToUint8Array", () => {
  it("converts base64url without padding", () => {
    expect(Array.from(urlBase64ToUint8Array("-_8"))).toEqual([251, 255]);
    expect(Array.from(urlBase64ToUint8Array("AQAB"))).toEqual([1, 0, 1]);
  });
});

describe("subscribe", () => {
  it("asks permission, subscribes with the converted key and posts to the backend", async () => {
    const d = makeDeps();
    expect(await subscribe(d)).toEqual({ status: "subscribed" });
    expect(d.requestPermission).toHaveBeenCalledOnce();
    const arg = d.pushManager.subscribe.mock.calls[0][0];
    expect(arg.userVisibleOnly).toBe(true);
    expect(Array.from(arg.applicationServerKey)).toEqual([1, 0, 1]);
    expect(d.api.registerPushSubscription).toHaveBeenCalledWith({ endpoint: "https://push.example/1", keys: { p256dh: "P", auth: "A" }, user_agent: ANDROID });
  });
  it("returns denied and does not subscribe when the person refuses", async () => {
    const d = makeDeps({ permission: "denied" });
    expect(await subscribe(d)).toEqual({ status: "denied" });
    expect(d.pushManager.subscribe).not.toHaveBeenCalled();
    expect(d.api.registerPushSubscription).not.toHaveBeenCalled();
  });
  it("does not register when the prompt is dismissed", async () => {
    const d = makeDeps({ permission: "default" });
    expect(await subscribe(d)).toEqual({ status: "dismissed" });
    expect(d.api.registerPushSubscription).not.toHaveBeenCalled();
  });
  it("does not even ask the permission when the backend is off", async () => {
    const d = makeDeps({ config: { enabled: false, vapid_public_key: null } });
    expect(await subscribe(d)).toEqual({ status: "disabled" });
    expect(d.requestPermission).not.toHaveBeenCalled();
  });
  it("reports error instead of throwing when the backend fails", async () => {
    const d = makeDeps();
    d.api.registerPushSubscription.mockRejectedValue(new Error("boom"));
    expect(await subscribe(d)).toEqual({ status: "error" });
  });
});

describe("unsubscribe", () => {
  it("deletes on the backend and unsubscribes the browser", async () => {
    const d = makeDeps();
    d.pushManager.getSubscription.mockResolvedValue(d.created);
    expect(await unsubscribe(d, { token: "t" })).toBe(true);
    expect(d.api.removePushSubscription).toHaveBeenCalledWith("https://push.example/1", { token: "t" });
    expect(d.created.unsubscribe).toHaveBeenCalled();
  });
  it("still unsubscribes the browser when the backend call fails", async () => {
    const d = makeDeps();
    d.pushManager.getSubscription.mockResolvedValue(d.created);
    d.api.removePushSubscription.mockRejectedValue(new Error("offline"));
    expect(await unsubscribe(d)).toBe(false);
    expect(d.created.unsubscribe).toHaveBeenCalled();
  });
  it("is a no-op without subscription", async () => {
    const d = makeDeps();
    expect(await unsubscribe(d)).toBe(true);
    expect(d.api.removePushSubscription).not.toHaveBeenCalled();
  });
});

describe("teardownPushOnLogout", () => {
  it("unsubscribes with the token read up front and clears the badge", async () => {
    const d = makeDeps();
    d.pushManager.getSubscription.mockResolvedValue(d.created);
    await teardownPushOnLogout(d);
    expect(d.api.removePushSubscription).toHaveBeenCalledWith("https://push.example/1", { token: "tok" });
    expect(d.setBadge).toHaveBeenCalledWith(0);
  });
  it("never rejects, even if everything fails", async () => {
    const d = makeDeps();
    d.getRegistration = async () => { throw new Error("x"); };
    d.setBadge.mockRejectedValue(new Error("y"));
    await expect(teardownPushOnLogout(d)).resolves.toBeUndefined();
  });
  it("does nothing on an unsupported browser", async () => {
    const d = makeDeps({ env: {} });
    await teardownPushOnLogout(d);
    expect(d.setBadge).not.toHaveBeenCalled();
  });
});

describe("syncOnStart", () => {
  const granted = { ...full, permission: "granted" };
  it("does not call the backend without a subscription", async () => {
    const d = makeDeps({ env: granted });
    expect(await syncOnStart(d)).toBe(false);
    expect(d.api.getPushConfig).not.toHaveBeenCalled();
    expect(d.api.registerPushSubscription).not.toHaveBeenCalled();
  });
  it("does nothing without granted permission", async () => {
    const d = makeDeps({ env: full });
    expect(await syncOnStart(d)).toBe(false);
    expect(d.api.registerPushSubscription).not.toHaveBeenCalled();
  });
  it("does nothing when the backend is disabled", async () => {
    const d = makeDeps({ env: granted, config: { enabled: false, vapid_public_key: null } });
    d.pushManager.getSubscription.mockResolvedValue(d.created);
    expect(await syncOnStart(d)).toBe(false);
    expect(d.api.registerPushSubscription).not.toHaveBeenCalled();
    expect(d.api.getPushBadge).not.toHaveBeenCalled();
  });
  it("re-posts the subscription and updates the badge", async () => {
    const d = makeDeps({ env: granted });
    d.pushManager.getSubscription.mockResolvedValue(d.created);
    expect(await syncOnStart(d)).toBe(true);
    expect(d.api.registerPushSubscription).toHaveBeenCalledOnce();
    expect(d.setBadge).toHaveBeenCalledWith(2);
  });
  it("swallows backend failures", async () => {
    const d = makeDeps({ env: granted });
    d.pushManager.getSubscription.mockResolvedValue(d.created);
    d.api.registerPushSubscription.mockRejectedValue(new Error("x"));
    expect(await syncOnStart(d)).toBe(false);
  });
});

describe("createSyncThrottle", () => {
  it("runs at most once per interval unless forced", async () => {
    let t = 1_000_000;
    const run = vi.fn().mockResolvedValue(true);
    const sync = createSyncThrottle(run, { now: () => t });
    await sync(false);
    t += 5 * 60 * 1000;
    await sync(false);
    expect(run).toHaveBeenCalledTimes(1);
    await sync(true);
    expect(run).toHaveBeenCalledTimes(2);
    t += 10 * 60 * 1000;
    await sync(false);
    expect(run).toHaveBeenCalledTimes(3);
  });
});
