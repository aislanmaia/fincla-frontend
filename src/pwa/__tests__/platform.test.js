import { describe, expect, it } from "vitest";

import { getInstallSupport, isIos } from "../platform.js";

const UA = {
  iphoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
  iphoneFirefox: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/125.0 Mobile/15E148 Safari/605.1.15",
  iphoneEdge: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) EdgiOS/124.0 Mobile/15E148 Safari/605.1.15",
  iphoneInstagram: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0",
  iphoneFacebook: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/450.0]",
  iphoneGoogleApp: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/320.0 Mobile/15E148 Safari/604.1",
  iphoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.6367.88 Mobile/15E148 Safari/604.1",
  ipadAsMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15",
  androidChrome: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
  androidFirefox: "Mozilla/5.0 (Android 14; Mobile; rv:125.0) Gecko/125.0 Firefox/125.0",
  desktopChrome: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
};

describe("getInstallSupport", () => {
  it("iPhone Safari: manual steps", () => {
    expect(getInstallSupport({ userAgent: UA.iphoneSafari, maxTouchPoints: 5 })).toBe("ios");
  });
  it("iPhone Chrome, Firefox and Edge: same steps, wording for the browser menu", () => {
    for (const ua of [UA.iphoneChrome, UA.iphoneFirefox, UA.iphoneEdge]) {
      expect(getInstallSupport({ userAgent: ua, maxTouchPoints: 5 })).toBe("ios-browser");
    }
  });
  it("iOS in-app webviews (Instagram, Facebook): nothing offered", () => {
    expect(getInstallSupport({ userAgent: UA.iphoneInstagram, maxTouchPoints: 5 })).toBe("none");
    expect(getInstallSupport({ userAgent: UA.iphoneFacebook, maxTouchPoints: 5 })).toBe("none");
    expect(getInstallSupport({ userAgent: UA.iphoneGoogleApp, maxTouchPoints: 5 })).toBe("none");
    // WKWebView de app sem marcador próprio conhecido (TikTok, LinkedIn): falta o token do Safari.
    const tiktok = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_35.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store";
    expect(getInstallSupport({ userAgent: tiktok, maxTouchPoints: 5 })).toBe("none");
  });
  it("iPadOS reports a Mac UA: touch points tell it apart", () => {
    expect(isIos({ userAgent: UA.ipadAsMac, maxTouchPoints: 5 })).toBe(true);
    expect(getInstallSupport({ userAgent: UA.ipadAsMac, maxTouchPoints: 5 })).toBe("ios");
  });
  it("a real Mac (no touch) is not iOS", () => {
    expect(isIos({ userAgent: UA.ipadAsMac, maxTouchPoints: 0 })).toBe(false);
    expect(getInstallSupport({ userAgent: UA.ipadAsMac, maxTouchPoints: 0 })).toBe("none");
  });
  it("Android Chrome: prompt only when the browser handed it over", () => {
    expect(getInstallSupport({ userAgent: UA.androidChrome, maxTouchPoints: 5, hasPrompt: true })).toBe("prompt");
    expect(getInstallSupport({ userAgent: UA.androidChrome, maxTouchPoints: 5, hasPrompt: false })).toBe("none");
  });
  it("Android Firefox: no prompt, nothing offered", () => {
    expect(getInstallSupport({ userAgent: UA.androidFirefox, maxTouchPoints: 5 })).toBe("none");
  });
  it("desktop Chrome: prompt when available, else none", () => {
    expect(getInstallSupport({ userAgent: UA.desktopChrome, hasPrompt: true })).toBe("prompt");
    expect(getInstallSupport({ userAgent: UA.desktopChrome })).toBe("none");
  });
  it("already standalone wins over everything (display-mode or iOS navigator.standalone)", () => {
    expect(getInstallSupport({ userAgent: UA.androidChrome, hasPrompt: true, displayModeStandalone: true })).toBe("standalone");
    expect(getInstallSupport({ userAgent: UA.iphoneSafari, maxTouchPoints: 5, navStandalone: true })).toBe("standalone");
  });
});
