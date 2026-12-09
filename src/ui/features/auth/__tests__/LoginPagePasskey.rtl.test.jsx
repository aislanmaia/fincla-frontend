// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
import { PASSKEY_LOGIN_EVENT, PASSKEY_OFFER_EVENT } from "../../passkeys/passkeyEvents.js";
import { LoginPage } from "../LoginPage.jsx";

const OPTIONS = { challenge_id: "c1", options: { challenge: "abc" } };
const cancel = () => Object.assign(new Error("cancelled"), { name: "NotAllowedError" });
const httpError = (message) => new AxiosError("401", "ERR_BAD_REQUEST", undefined, undefined, { status: 401, data: { detail: { code: "unauthenticated", message } } });
const tooMany = (retryAfter = 120) => new AxiosError("429", "ERR_BAD_REQUEST", undefined, undefined, { status: 429, data: { detail: { code: "too_many_attempts", message: "x", retry_after: retryAfter } } });
const WAIT = "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.";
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
    expect(screen.getByRole("button", { name: "Entrar com Face ID ou Touch ID" })).toBeTruthy();
    unmount();
    delete window.PublicKeyCredential;
    renderLogin();
    expect(screen.queryByRole("button", { name: /Entrar com/ })).toBeNull();
  });

  it("logs in with the credential and signals the session (same post-login flow)", async () => {
    vi.mocked(startAuthentication).mockResolvedValue({ id: "cred" });
    vi.mocked(verifyLogin).mockResolvedValue({ token: "t" });
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID ou Touch ID" }));
    await waitFor(() => expect(loginEvents).toBe(1));
    expect(startAuthentication).toHaveBeenCalledWith({ optionsJSON: OPTIONS.options, useBrowserAutofill: false });
    expect(verifyLogin).toHaveBeenCalledWith({ challenge_id: "c1", credential: { id: "cred" } });
  });

  it("cancelling the system dialog is silent", async () => {
    // The user saw the system dialog for a while and closed it: not a failure.
    vi.mocked(startAuthentication).mockImplementation(() => new Promise((_, reject) => { setTimeout(() => reject(cancel()), 1700); }));
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID ou Touch ID" }));
    await waitFor(() => expect(startAuthentication).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole("button", { name: "Entrar com Face ID ou Touch ID" })).not.toBeDisabled(), { timeout: 4000 });
    expect(screen.queryByText(/biometria/)).toBeNull();
    expect(verifyLogin).not.toHaveBeenCalled();
    expect(loginEvents).toBe(0);
  });

  it("a biometric failure shows only the message, without painting the fields red", async () => {
    vi.mocked(startAuthentication).mockResolvedValue({ id: "cred" });
    vi.mocked(verifyLogin).mockRejectedValue(httpError("Não foi possível entrar com a biometria."));
    renderLogin();
    const fields = [screen.getByPlaceholderText("seu@email.com"), screen.getByPlaceholderText("••••••••")];
    const before = fields.map((f) => f.style.border);
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID ou Touch ID" }));
    await screen.findByText("Não foi possível entrar com a biometria.");
    expect(fields.map((f) => f.style.border)).toEqual(before);
  });

  it("a NotAllowedError that arrives at once (expired tap) asks to tap again instead of staying silent", async () => {
    vi.mocked(startAuthentication).mockRejectedValue(cancel());
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID ou Touch ID" }));
    expect(await screen.findByText("Não deu para abrir a biometria. Toque de novo.")).toBeTruthy();
  });

  it("a NotAllowedError after a long network wait asks to tap again", async () => {
    vi.mocked(getLoginOptions).mockImplementation(() => new Promise((resolve) => { setTimeout(() => resolve(OPTIONS), 2200); }));
    vi.mocked(startAuthentication).mockImplementation(() => new Promise((_, reject) => { setTimeout(() => reject(cancel()), 1700); }));
    renderLogin();
    // The autofill prefetch also waits; click while it is still pending, so the button fetches on its own.
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID ou Touch ID" }));
    expect(await screen.findByText("Não deu para abrir a biometria. Toque de novo.", {}, { timeout: 6000 })).toBeTruthy();
  }, 10000);

  it("the button uses the options fetched in the background (no network wait at the tap) and asks for a quick fetch otherwise", async () => {
    vi.mocked(startAuthentication).mockResolvedValue({ id: "cred" });
    vi.mocked(verifyLogin).mockResolvedValue({ token: "t" });
    renderLogin();
    await waitFor(() => expect(getLoginOptions).toHaveBeenCalledTimes(1));
    await act(async () => {});
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID ou Touch ID" }));
    await waitFor(() => expect(loginEvents).toBe(1));
    expect(getLoginOptions).toHaveBeenCalledTimes(1);
    expect(verifyLogin).toHaveBeenCalledWith({ challenge_id: "c1", credential: { id: "cred" } });
  });

  it("after a successful button login the autofill is not armed again", async () => {
    vi.mocked(browserSupportsWebAuthnAutofill).mockResolvedValue(true);
    vi.mocked(startAuthentication).mockImplementation(({ useBrowserAutofill }) => (useBrowserAutofill ? new Promise(() => {}) : Promise.resolve({ id: "cred" })));
    vi.mocked(verifyLogin).mockResolvedValue({ token: "t" });
    renderLogin();
    await waitFor(() => expect(startAuthentication).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID ou Touch ID" }));
    await waitFor(() => expect(loginEvents).toBe(1));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(startAuthentication).toHaveBeenCalledTimes(2);
    expect(vi.mocked(startAuthentication).mock.calls.filter(([a]) => a.useBrowserAutofill)).toHaveLength(1);
  });

  it("password login is blocked (button and Enter) while the biometric ceremony runs", async () => {
    const onLogin = vi.fn();
    let finish;
    vi.mocked(startAuthentication).mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    vi.mocked(verifyLogin).mockResolvedValue({ token: "t" });
    render(<LoginPage onLogin={onLogin} />);
    await waitFor(() => expect(getLoginOptions).toHaveBeenCalled());
    fireEvent.change(screen.getByPlaceholderText("seu@email.com"), { target: { value: "a@b.com" } });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID ou Touch ID" }));
    await waitFor(() => expect(startAuthentication).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: "Entrar na conta" })).toBeDisabled();
    fireEvent.keyDown(screen.getByPlaceholderText("••••••••"), { key: "Enter" });
    expect(onLogin).not.toHaveBeenCalled();
    await act(async () => { finish({ id: "cred" }); });
  });

  it("shows the backend's message on a 401", async () => {
    vi.mocked(startAuthentication).mockResolvedValue({ id: "cred" });
    vi.mocked(verifyLogin).mockRejectedValue(httpError("Não foi possível entrar com a biometria. Tente de novo ou use sua senha."));
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID ou Touch ID" }));
    expect(await screen.findByText("Não foi possível entrar com a biometria. Tente de novo ou use sua senha.")).toBeTruthy();
    expect(loginEvents).toBe(0);
  });

  it("falls back to a generic message for a non-HTTP failure", async () => {
    vi.mocked(startAuthentication).mockRejectedValue(Object.assign(new Error("x"), { name: "SecurityError" }));
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID ou Touch ID" }));
    expect(await screen.findByText(/Não foi possível entrar com a biometria/)).toBeTruthy();
  });
});

describe("LoginPage 429", () => {
  it("shows the friendly wait message when the button hits the limit", async () => {
    vi.mocked(getLoginOptions).mockRejectedValue(tooMany());
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID ou Touch ID" }));
    expect(await screen.findByText(WAIT)).toBeTruthy();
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

describe("LoginPage password login announces the offer", () => {
  const fill = () => {
    fireEvent.change(screen.getByPlaceholderText("seu@email.com"), { target: { value: "a@b.c" } });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), { target: { value: "secret" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar na conta" }));
  };
  const listen = () => {
    const seen = vi.fn();
    window.addEventListener(PASSKEY_OFFER_EVENT, seen);
    return { seen, off: () => window.removeEventListener(PASSKEY_OFFER_EVENT, seen) };
  };

  it("after a successful password login, with the onboarding state", async () => {
    const { seen, off } = listen();
    const onLogin = vi.fn().mockResolvedValue({ isAuthenticated: true, isBootstrapping: false, user: { id: "u1", onboarding_completed: true } });
    render(<LoginPage onLogin={onLogin} />);
    fill();
    await waitFor(() => expect(seen).toHaveBeenCalledTimes(1));
    expect(seen.mock.calls[0][0].detail).toEqual({ userId: "u1", email: "a@b.c", onboardingRequired: false });
    off();
  });

  it("flags a pending onboarding", async () => {
    const { seen, off } = listen();
    const onLogin = vi.fn().mockResolvedValue({ isAuthenticated: true, isBootstrapping: false, user: { id: "u1", onboarding_completed: false } });
    render(<LoginPage onLogin={onLogin} />);
    fill();
    await waitFor(() => expect(seen).toHaveBeenCalledTimes(1));
    expect(seen.mock.calls[0][0].detail.onboardingRequired).toBe(true);
    off();
  });

  it("does not announce when the login fails, nor for a passkey login", async () => {
    const { seen, off } = listen();
    const onLogin = vi.fn().mockRejectedValue(new Error("Credenciais inválidas"));
    render(<LoginPage onLogin={onLogin} />);
    fill();
    expect(await screen.findByText("Credenciais inválidas")).toBeTruthy();
    vi.mocked(startAuthentication).mockResolvedValue({ id: "cred" });
    vi.mocked(verifyLogin).mockResolvedValue({ token: "t" });
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID ou Touch ID" }));
    await waitFor(() => expect(loginEvents).toBe(1));
    expect(seen).not.toHaveBeenCalled();
    off();
  });
});

describe("LoginPage autofill priority and renewal", () => {
  it("a click on the button wins over an autofill still waiting for the options", async () => {
    vi.mocked(browserSupportsWebAuthnAutofill).mockResolvedValue(true);
    let releaseAutofillOptions;
    vi.mocked(getLoginOptions)
      .mockImplementationOnce(() => new Promise((resolve) => { releaseAutofillOptions = () => resolve(OPTIONS); }))
      .mockResolvedValue(OPTIONS);
    let finishButton;
    vi.mocked(startAuthentication).mockImplementation(() => new Promise((_, reject) => { finishButton = () => reject(Object.assign(new Error("closed"), { name: "AbortError" })); }));
    vi.mocked(verifyLogin).mockResolvedValue({ token: "t" });
    renderLogin();
    await waitFor(() => expect(getLoginOptions).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID ou Touch ID" }));
    await waitFor(() => expect(startAuthentication).toHaveBeenCalledTimes(1));
    expect(startAuthentication).toHaveBeenLastCalledWith({ optionsJSON: OPTIONS.options, useBrowserAutofill: false });

    // The autofill options arrive late: it must NOT open its ceremony over the button's.
    await act(async () => { releaseAutofillOptions(); });
    expect(startAuthentication).toHaveBeenCalledTimes(1);

    // Only after the button's ceremony ends is the autofill armed again.
    await act(async () => { finishButton(); });
    await waitFor(() => expect(startAuthentication).toHaveBeenCalledTimes(2));
    expect(startAuthentication).toHaveBeenLastCalledWith({ optionsJSON: OPTIONS.options, useBrowserAutofill: true });
  });

  describe("with fake timers", () => {
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });
    const tick = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

    it("renews the waiting ceremony every ~4 minutes while the screen is open", async () => {
      vi.mocked(browserSupportsWebAuthnAutofill).mockResolvedValue(true);
      vi.mocked(startAuthentication).mockReturnValue(new Promise(() => {}));
      const { unmount } = renderLogin();
      await tick(0);
      expect(getLoginOptions).toHaveBeenCalledTimes(1);
      await tick(3 * 60 * 1000);
      expect(getLoginOptions).toHaveBeenCalledTimes(1);
      await tick(61 * 1000);
      expect(getLoginOptions).toHaveBeenCalledTimes(2);
      await tick(4 * 60 * 1000);
      expect(getLoginOptions).toHaveBeenCalledTimes(3);
      unmount();
      await tick(10 * 60 * 1000);
      expect(getLoginOptions).toHaveBeenCalledTimes(3);
    });

    it("re-arms after a failure (401) of the autofill, showing the backend message", async () => {
      vi.mocked(browserSupportsWebAuthnAutofill).mockResolvedValue(true);
      vi.mocked(startAuthentication).mockResolvedValue({ id: "cred" });
      vi.mocked(verifyLogin).mockRejectedValueOnce(httpError("Desafio expirado.")).mockResolvedValue({ token: "t" });
      renderLogin();
      await tick(0);
      expect(screen.getByText("Desafio expirado.")).toBeTruthy();
      expect(getLoginOptions).toHaveBeenCalledTimes(1);
      await tick(10 * 1000);
      expect(getLoginOptions).toHaveBeenCalledTimes(2);
      expect(loginEvents).toBe(1);
    });

    it("re-arms after an options failure too", async () => {
      vi.mocked(browserSupportsWebAuthnAutofill).mockResolvedValue(true);
      vi.mocked(getLoginOptions).mockRejectedValueOnce(new Error("down")).mockResolvedValue(OPTIONS);
      vi.mocked(startAuthentication).mockReturnValue(new Promise(() => {}));
      renderLogin();
      await tick(0);
      await tick(10 * 1000);
      expect(getLoginOptions).toHaveBeenCalledTimes(2);
      expect(startAuthentication).toHaveBeenCalledTimes(1);
    });

    it("backs off 10s, 30s, then 60s (cap) between failed autofill re-arms", async () => {
      vi.mocked(browserSupportsWebAuthnAutofill).mockResolvedValue(true);
      vi.mocked(getLoginOptions).mockRejectedValue(new Error("down"));
      renderLogin();
      await tick(0);
      expect(getLoginOptions).toHaveBeenCalledTimes(1);
      await tick(9_999);
      expect(getLoginOptions).toHaveBeenCalledTimes(1);
      await tick(1);
      expect(getLoginOptions).toHaveBeenCalledTimes(2);
      await tick(29_999);
      expect(getLoginOptions).toHaveBeenCalledTimes(2);
      await tick(1);
      expect(getLoginOptions).toHaveBeenCalledTimes(3);
      await tick(59_999);
      expect(getLoginOptions).toHaveBeenCalledTimes(3);
      await tick(1);
      expect(getLoginOptions).toHaveBeenCalledTimes(4);
      await tick(60_000);
      expect(getLoginOptions).toHaveBeenCalledTimes(5);
    });

    it("after a 429 the autofill waits for retry_after instead of re-arming every 10 s", async () => {
      vi.mocked(browserSupportsWebAuthnAutofill).mockResolvedValue(true);
      vi.mocked(getLoginOptions).mockRejectedValueOnce(tooMany(300)).mockResolvedValue(OPTIONS);
      vi.mocked(startAuthentication).mockReturnValue(new Promise(() => {}));
      renderLogin();
      await tick(0);
      expect(screen.queryByText(WAIT)).toBeNull(); // background failure is silent
      await tick(299_000);
      expect(getLoginOptions).toHaveBeenCalledTimes(1);
      await tick(1_000);
      expect(getLoginOptions).toHaveBeenCalledTimes(2);
    });

    it("only a verify failure (after choosing a credential) is shown, and never over an existing error", async () => {
      vi.mocked(browserSupportsWebAuthnAutofill).mockResolvedValue(true);
      vi.mocked(startAuthentication).mockResolvedValue({ id: "cred" });
      vi.mocked(verifyLogin).mockRejectedValue(httpError("Desafio expirado."));
      render(<LoginPage onLogin={vi.fn()} initialError="Sua sessão expirou." />);
      await tick(0);
      expect(screen.getByText("Sua sessão expirou.")).toBeTruthy();
      expect(screen.queryByText("Desafio expirado.")).toBeNull();
    });

    it("renews a stale armed challenge when the page becomes visible again", async () => {
      vi.mocked(browserSupportsWebAuthnAutofill).mockResolvedValue(true);
      vi.mocked(startAuthentication).mockReturnValue(new Promise(() => {}));
      renderLogin();
      await tick(0);
      expect(getLoginOptions).toHaveBeenCalledTimes(1);
      // Timers asleep (background tab): only the visibility event can renew.
      vi.setSystemTime(Date.now() + 5 * 60 * 1000);
      await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
      await tick(0);
      expect(getLoginOptions).toHaveBeenCalledTimes(2);
    });

    it("does not renew on visibility while the challenge is still fresh", async () => {
      vi.mocked(browserSupportsWebAuthnAutofill).mockResolvedValue(true);
      vi.mocked(startAuthentication).mockReturnValue(new Promise(() => {}));
      renderLogin();
      await tick(0);
      await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
      await tick(0);
      expect(getLoginOptions).toHaveBeenCalledTimes(1);
    });

    it("a 429 on the button also keeps the autofill quiet until the wait is over", async () => {
      vi.mocked(browserSupportsWebAuthnAutofill).mockResolvedValue(true);
      vi.mocked(startAuthentication).mockReturnValue(new Promise(() => {}));
      vi.mocked(getLoginOptions).mockRejectedValueOnce(new Error("down"));
      renderLogin();
      await tick(0);
      expect(getLoginOptions).toHaveBeenCalledTimes(1);
      vi.mocked(getLoginOptions).mockRejectedValueOnce(tooMany(90)).mockResolvedValue(OPTIONS);
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Entrar com Face ID ou Touch ID" })); });
      await tick(0);
      expect(getLoginOptions).toHaveBeenCalledTimes(2);
      expect(screen.getByText(WAIT)).toBeTruthy();
      await tick(80_000);
      expect(getLoginOptions).toHaveBeenCalledTimes(2);
      await tick(10_000);
      expect(getLoginOptions).toHaveBeenCalledTimes(3);
    });
  });
});
