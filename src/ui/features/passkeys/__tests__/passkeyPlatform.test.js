// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { hasPlatformAuthenticator, hasWebAuthn, isPasskeyCancel, passkeyDeviceName, passkeyLoginLabel, passkeyMethodName } from "../passkeyPlatform.js";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36";

afterEach(() => { vi.unstubAllGlobals(); delete window.PublicKeyCredential; });

describe("passkey label by platform", () => {
  it("iPhone -> Face ID ou Touch ID", () => expect(passkeyLoginLabel({ userAgent: IPHONE })).toBe("Entrar com Face ID ou Touch ID"));
  it("iPad that poses as a Mac (touch screen) -> Face ID ou Touch ID", () => expect(passkeyMethodName({ userAgent: MAC, maxTouchPoints: 5 })).toBe("Face ID ou Touch ID"));
  it("Android -> digital", () => expect(passkeyLoginLabel({ userAgent: ANDROID })).toBe("Entrar com digital"));
  it("Mac -> biometria", () => expect(passkeyLoginLabel({ userAgent: MAC })).toBe("Entrar com biometria"));
  it("everything else -> biometria", () => {
    expect(passkeyLoginLabel({ userAgent: WINDOWS })).toBe("Entrar com biometria");
    expect(passkeyLoginLabel({})).toBe("Entrar com biometria");
  });
});

describe("device name", () => {
  it("derives a friendly name from the user agent", () => {
    expect(passkeyDeviceName({ userAgent: IPHONE })).toBe("iPhone");
    expect(passkeyDeviceName({ userAgent: ANDROID })).toBe("Android");
    expect(passkeyDeviceName({ userAgent: MAC })).toBe("Mac");
    expect(passkeyDeviceName({ userAgent: MAC, maxTouchPoints: 5 })).toBe("iPad");
    expect(passkeyDeviceName({ userAgent: WINDOWS })).toBe("Windows");
    expect(passkeyDeviceName({ userAgent: "X11; Linux x86_64" })).toBe("Linux");
    expect(passkeyDeviceName({ userAgent: "curl" })).toBeNull();
  });
});

describe("support", () => {
  it("WebAuthn support is the existence of PublicKeyCredential", () => {
    expect(hasWebAuthn()).toBe(false);
    window.PublicKeyCredential = function PublicKeyCredential() {};
    expect(hasWebAuthn()).toBe(true);
  });

  it("the offer also needs a platform authenticator", async () => {
    expect(await hasPlatformAuthenticator()).toBe(false);
    window.PublicKeyCredential = { isUserVerifyingPlatformAuthenticatorAvailable: vi.fn().mockResolvedValue(true) };
    expect(await hasPlatformAuthenticator()).toBe(true);
    window.PublicKeyCredential = { isUserVerifyingPlatformAuthenticatorAvailable: vi.fn().mockResolvedValue(false) };
    expect(await hasPlatformAuthenticator()).toBe(false);
    window.PublicKeyCredential = { isUserVerifyingPlatformAuthenticatorAvailable: vi.fn().mockRejectedValue(new Error("x")) };
    expect(await hasPlatformAuthenticator()).toBe(false);
    window.PublicKeyCredential = function PublicKeyCredential() {};
    expect(await hasPlatformAuthenticator()).toBe(false);
  });

  it("cancel = NotAllowedError or AbortError", () => {
    expect(isPasskeyCancel({ name: "NotAllowedError" })).toBe(true);
    expect(isPasskeyCancel({ name: "AbortError" })).toBe(true);
    expect(isPasskeyCancel({ name: "InvalidStateError" })).toBe(false);
    expect(isPasskeyCancel(null)).toBe(false);
  });
});
