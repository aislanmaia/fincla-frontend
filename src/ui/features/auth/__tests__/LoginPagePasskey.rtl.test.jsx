// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AxiosError } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@simplewebauthn/browser", () => ({
  startAuthentication: vi.fn(),
  startRegistration: vi.fn(),
  browserSupportsWebAuthnAutofill: vi.fn(),
  WebAuthnAbortService: { cancelCeremony: vi.fn() },
}));
vi.mock("../../../../api/passkeys", () => ({ getLoginOptions: vi.fn(), verifyLogin: vi.fn() }));

import { WebAuthnAbortService, browserSupportsWebAuthnAutofill, startAuthentication } from "@simplewebauthn/browser";
import { getLoginOptions, verifyLogin } from "../../../../api/passkeys";
import { PASSKEY_LOGIN_EVENT } from "../../passkeys/passkeyEvents.js";
import { LoginPage } from "../LoginPage.jsx";

const OPTIONS = { challenge_id: "c1", options: { challenge: "abc" } };
const cancel = () => Object.assign(new Error("cancelled"), { name: "NotAllowedError" });
const httpError = (message) => new AxiosError("401", "ERR_BAD_REQUEST", undefined, undefined, { status: 401, data: { detail: { code: "unauthenticated", message } } });
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1";

let loginEvents;
const onLoginEvent = () => { loginEvents += 1; };

beforeEach(() => {
  vi.clearAllMocks();
  loginEvents = 0;
  window.addEventListener(PASSKEY_LOGIN_EVENT, onLoginEvent);
  window.PublicKeyCredential = function PublicKeyCredential() {};
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IPHONE);
  vi.mocked(browserSupportsWebAuthnAutofill).mockResolvedValue(false);
  vi.mocked(getLoginOptions).mockResolvedValue(OPTIONS);
});
afterEach(() => {
  cleanup();
  window.removeEventListener(PASSKEY_LOGIN_EVENT, onLoginEvent);
  delete window.PublicKeyCredential;
  vi.restoreAllMocks();
});

const renderLogin = () => render(<LoginPage onLogin={vi.fn()} />);

describe("LoginPage passkey button", () => {
  it("is labelled by platform and hidden without WebAuthn", () => {
    const { unmount } = renderLogin();
    expect(screen.getByRole("button", { name: "Entrar com Face ID" })).toBeTruthy();
    unmount();
    delete window.PublicKeyCredential;
    renderLogin();
    expect(screen.queryByRole("button", { name: /Entrar com/ })).toBeNull();
  });

  it("logs in with the credential and signals the session (same post-login flow)", async () => {
    vi.mocked(startAuthentication).mockResolvedValue({ id: "cred" });
    vi.mocked(verifyLogin).mockResolvedValue({ token: "t" });
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID" }));
    await waitFor(() => expect(loginEvents).toBe(1));
    expect(startAuthentication).toHaveBeenCalledWith({ optionsJSON: OPTIONS.options, useBrowserAutofill: false });
    expect(verifyLogin).toHaveBeenCalledWith({ challenge_id: "c1", credential: { id: "cred" } });
  });

  it("cancelling the system dialog is silent", async () => {
    vi.mocked(startAuthentication).mockRejectedValue(cancel());
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID" }));
    await waitFor(() => expect(startAuthentication).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole("button", { name: "Entrar com Face ID" })).not.toBeDisabled());
    expect(screen.queryByText(/biometria/)).toBeNull();
    expect(verifyLogin).not.toHaveBeenCalled();
    expect(loginEvents).toBe(0);
  });

  it("shows the backend's message on a 401", async () => {
    vi.mocked(startAuthentication).mockResolvedValue({ id: "cred" });
    vi.mocked(verifyLogin).mockRejectedValue(httpError("Não foi possível entrar com a biometria. Tente de novo ou use sua senha."));
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID" }));
    expect(await screen.findByText("Não foi possível entrar com a biometria. Tente de novo ou use sua senha.")).toBeTruthy();
    expect(loginEvents).toBe(0);
  });

  it("falls back to a generic message for a non-HTTP failure", async () => {
    vi.mocked(startAuthentication).mockRejectedValue(Object.assign(new Error("x"), { name: "SecurityError" }));
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID" }));
    expect(await screen.findByText(/Não foi possível entrar com a biometria/)).toBeTruthy();
  });
});

describe("LoginPage conditional UI (autofill)", () => {
  it("tags the e-mail field and waits for a passkey in the autofill", async () => {
    vi.mocked(browserSupportsWebAuthnAutofill).mockResolvedValue(true);
    vi.mocked(startAuthentication).mockResolvedValue({ id: "cred" });
    vi.mocked(verifyLogin).mockResolvedValue({ token: "t" });
    renderLogin();
    expect(screen.getByPlaceholderText("seu@email.com")).toHaveAttribute("autocomplete", "username webauthn");
    await waitFor(() => expect(loginEvents).toBe(1));
    expect(startAuthentication).toHaveBeenCalledWith({ optionsJSON: OPTIONS.options, useBrowserAutofill: true });
  });

  it("aborts the pending ceremony on unmount", async () => {
    vi.mocked(browserSupportsWebAuthnAutofill).mockResolvedValue(true);
    vi.mocked(startAuthentication).mockReturnValue(new Promise(() => {}));
    const { unmount } = renderLogin();
    await waitFor(() => expect(startAuthentication).toHaveBeenCalled());
    unmount();
    expect(WebAuthnAbortService.cancelCeremony).toHaveBeenCalled();
  });

  it("an aborted autofill ceremony does not show an error", async () => {
    vi.mocked(browserSupportsWebAuthnAutofill).mockResolvedValue(true);
    vi.mocked(startAuthentication).mockRejectedValue(Object.assign(new Error("x"), { name: "AbortError" }));
    renderLogin();
    await waitFor(() => expect(startAuthentication).toHaveBeenCalled());
    expect(screen.queryByText(/biometria/)).toBeNull();
  });
});
