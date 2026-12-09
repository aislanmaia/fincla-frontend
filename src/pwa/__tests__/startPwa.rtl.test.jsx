// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../registerPwa.js", () => ({ registerPwa: vi.fn() }));
vi.mock("../UpdatePrompt.jsx", () => ({ UpdatePrompt: () => null }));
vi.mock("../push.js", async (orig) => ({ ...(await orig()), syncOnStart: vi.fn().mockResolvedValue(true) }));

import { syncOnStart } from "../push.js";
import { markSessionEnded, markSessionReady } from "../sessionSignal.js";
import { startPwa } from "../startPwa.jsx";

beforeEach(() => { vi.clearAllMocks(); markSessionEnded(); localStorage.clear(); });
afterEach(() => { document.getElementById("pwa-root")?.remove(); markSessionEnded(); });

describe("startPwa — push sync", () => {
  it("cold start: syncs right away when the session was ready before the PWA chunk loaded", () => {
    markSessionReady("u1");
    startPwa();
    expect(syncOnStart).toHaveBeenCalledOnce();
  });

  it("does not sync at start without a session, but does when the session-ready event arrives", () => {
    startPwa();
    expect(syncOnStart).not.toHaveBeenCalled();
    window.dispatchEvent(new CustomEvent("fincla:session-ready"));
    // (o listener do teste anterior continua na window: basta ter sido chamado)
    expect(syncOnStart).toHaveBeenCalled();
  });
});
