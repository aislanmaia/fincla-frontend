import { describe, expect, it } from "vitest";

import { isCacheableAssetResponse } from "../assetResponse.js";

const res = (status, type) => new Response("x", { status, headers: type ? { "content-type": type } : {} });

describe("isCacheableAssetResponse", () => {
  it("accepts 200 with the matching type", () => {
    expect(isCacheableAssetResponse(res(200, "text/javascript; charset=utf-8"), "/assets/a-1.js")).toBe(true);
    expect(isCacheableAssetResponse(res(200, "application/javascript"), "/assets/a-1.js")).toBe(true);
    expect(isCacheableAssetResponse(res(200, "text/css"), "/assets/a-1.css")).toBe(true);
    expect(isCacheableAssetResponse(res(200, "font/woff2"), "/assets/f-1.woff2")).toBe(true);
    expect(isCacheableAssetResponse(res(200, "font/woff"), "/assets/f-1.woff")).toBe(true);
  });
  it("rejects the SPA fallback (200 text/html) for any asset extension", () => {
    for (const p of ["/assets/a.js", "/assets/a.css", "/assets/f.woff2"]) {
      expect(isCacheableAssetResponse(res(200, "text/html; charset=utf-8"), p)).toBe(false);
    }
  });
  it("rejects non-200, missing type, unknown extension and null", () => {
    expect(isCacheableAssetResponse(res(404, "text/javascript"), "/assets/a.js")).toBe(false);
    expect(isCacheableAssetResponse(res(206, "text/javascript"), "/assets/a.js")).toBe(false);
    expect(isCacheableAssetResponse(res(200, null), "/assets/a.js")).toBe(false);
    expect(isCacheableAssetResponse(res(200, "image/png"), "/assets/a.png")).toBe(false);
    expect(isCacheableAssetResponse(null, "/assets/a.js")).toBe(false);
  });
});
