// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../passkeyActions.js", async (orig) => ({ ...(await orig()), registerThisDevice: vi.fn(), resumeRegistration: vi.fn() }));
vi.mock("../passkeyPlatform.js", async (orig) => ({ ...(await orig()), hasPlatformAuthenticator: vi.fn() }));

import { WebAuthnAbortService } from "@simplewebauthn/browser";
import { registerThisDevice, resumeRegistration } from "../passkeyActions.js";
import { PASSKEY_OFFER_EVENT } from "../passkeyEvents.js";
import { hasPlatformAuthenticator } from "../passkeyPlatform.js";
import { markSessionEnded, markSessionReady } from "../../../../pwa/sessionSignal.js";
import { PasskeyOffer, offerDismissedKey } from "../PasskeyOffer.jsx";

/** Login por senha concluído: sessão pronta do usuário, onboarding feito, numa tela do app. */
const offer = (userId = "u1", detail = {}) => act(async () => {
  markSessionReady(userId);
  window.dispatchEvent(new CustomEvent(PASSKEY_OFFER_EVENT, { detail: { userId, onboardingRequired: false, ...detail } }));
});
const TITLE = "Entrar mais rápido da próxima vez?";

const setWide = (matches) => { window.matchMedia = vi.fn().mockReturnValue({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() }); };

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.history.pushState({}, "", "/dashboard");
  setWide(true);
  markSessionEnded();
  vi.mocked(hasPlatformAuthenticator).mockResolvedValue(true);
});
afterEach(() => { cleanup(); delete window.matchMedia; });

describe("PasskeyOffer", () => {
  it("does not open when the session is not ready (and does not queue for later)", async () => {
    render(<PasskeyOffer />);
    await act(async () => { window.dispatchEvent(new CustomEvent(PASSKEY_OFFER_EVENT, { detail: { userId: "u1", onboardingRequired: false } })); });
    expect(hasPlatformAuthenticator).not.toHaveBeenCalled();
    markSessionReady("u1");
    await act(async () => {});
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not open for someone else's session", async () => {
    render(<PasskeyOffer />);
    markSessionReady("other");
    await act(async () => { window.dispatchEvent(new CustomEvent(PASSKEY_OFFER_EVENT, { detail: { userId: "u1", onboardingRequired: false } })); });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not open while onboarding is pending", async () => {
    render(<PasskeyOffer />);
    await offer("u1", { onboardingRequired: true });
    expect(hasPlatformAuthenticator).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each(["/checkout/payment", "/checkout", "/oauth/consent", "/onboarding", "/login"])("does not open on %s", async (path) => {
    window.history.pushState({}, "", path);
    render(<PasskeyOffer />);
    await offer();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(hasPlatformAuthenticator).not.toHaveBeenCalled();
  });

  it("does not open if the route turned into checkout while the backend was being asked", async () => {
    vi.mocked(hasPlatformAuthenticator).mockImplementation(async () => { window.history.pushState({}, "", "/checkout"); return true; });
    render(<PasskeyOffer />);
    await offer();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes by itself when the session ends, without recording a refusal", async () => {
    render(<PasskeyOffer />);
    await offer();
    expect(await screen.findByRole("dialog")).toBeTruthy();
    act(() => markSessionEnded());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.localStorage.getItem(offerDismissedKey("u1"))).toBeNull();
  });

  it("Esc and the backdrop only close (no permanent refusal); an explicit 'Agora não' refuses", async () => {
    render(<PasskeyOffer />);
    await offer();
    fireEvent.keyDown(await screen.findByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.localStorage.getItem(offerDismissedKey("u1"))).toBeNull();

    await offer();
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(dialog);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.localStorage.getItem(offerDismissedKey("u1"))).toBeNull();

    await offer();
    fireEvent.click(await screen.findByRole("button", { name: "Agora não" }));
    expect(window.localStorage.getItem(offerDismissedKey("u1"))).toBe("1");
  });

  it("while activating, Esc, backdrop and 'Agora não' do nothing; the dialog is labelled by its title", async () => {
    let finish;
    vi.mocked(registerThisDevice).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    render(<PasskeyOffer />);
    await offer();
    const dialog = await screen.findByRole("dialog", { name: TITLE });
    expect(dialog).toHaveAttribute("aria-labelledby");
    fireEvent.click(screen.getByRole("button", { name: /^Ativar / }));
    await waitFor(() => expect(registerThisDevice).toHaveBeenCalled());
    fireEvent.keyDown(dialog, { key: "Escape" });
    fireEvent.click(dialog);
    expect(screen.getByRole("button", { name: "Agora não" })).toBeDisabled();
    expect(screen.getByRole("dialog")).toBeTruthy();
    await act(async () => { finish({ id: "p1" }); });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // Activated on this device: remembered (not offered again), same flag as a refusal.
    expect(window.localStorage.getItem(offerDismissedKey("u1"))).toBe("1");
  });

  it("shows once after a password login and 'Agora não' persists per user", async () => {
    render(<PasskeyOffer />);
    await offer();
    expect(await screen.findByRole("dialog", { name: TITLE })).toBeTruthy();
    expect(screen.getByText(/para entrar no Fincla sem digitar a senha/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Agora não" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.localStorage.getItem(offerDismissedKey("u1"))).toBe("1");

    hasPlatformAuthenticator.mockClear();
    await offer();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(hasPlatformAuthenticator).not.toHaveBeenCalled();

    // another user on the same device is still offered
    await offer("u2");
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  it("offers this device even if the account already has passkeys on other devices (once per device)", async () => {
    // The account's passkey list is irrelevant: only this device's local flag counts.
    render(<PasskeyOffer />);
    await offer();
    expect(await screen.findByRole("dialog", { name: TITLE })).toBeTruthy();
  });

  it("activating records this device, so the offer does not come back", async () => {
    vi.mocked(registerThisDevice).mockResolvedValue({ id: "p1" });
    render(<PasskeyOffer />);
    await offer();
    fireEvent.click(await screen.findByRole("button", { name: /^Ativar / }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(window.localStorage.getItem(offerDismissedKey("u1"))).toBe("1");
    await offer();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a failed activation does not record the device", async () => {
    vi.mocked(registerThisDevice).mockRejectedValueOnce(Object.assign(new Error("x"), { name: "InvalidStateError" }));
    render(<PasskeyOffer />);
    await offer();
    fireEvent.click(await screen.findByRole("button", { name: /^Ativar / }));
    await screen.findByRole("alert");
    expect(window.localStorage.getItem(offerDismissedKey("u1"))).toBeNull();
  });

  it("does not show without a platform authenticator", async () => {
    vi.mocked(hasPlatformAuthenticator).mockResolvedValue(false);
    render(<PasskeyOffer />);
    await offer();
    await waitFor(() => expect(hasPlatformAuthenticator).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("activating registers the device and closes", async () => {
    vi.mocked(registerThisDevice).mockResolvedValue({ id: "p1" });
    render(<PasskeyOffer />);
    await offer();
    fireEvent.click(await screen.findByRole("button", { name: /^Ativar / }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(registerThisDevice).toHaveBeenCalledTimes(1);
  });

  it("closing the system prompt keeps the offer quietly; InvalidStateError explains", async () => {
    vi.mocked(registerThisDevice).mockRejectedValueOnce(Object.assign(new Error("x"), { name: "NotAllowedError" }));
    render(<PasskeyOffer />);
    await offer();
    fireEvent.click(await screen.findByRole("button", { name: /^Ativar / }));
    await waitFor(() => expect(registerThisDevice).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();

    vi.mocked(registerThisDevice).mockRejectedValueOnce(Object.assign(new Error("x"), { name: "InvalidStateError" }));
    fireEvent.click(screen.getByRole("button", { name: /^Ativar / }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Este aparelho já está cadastrado.");
  });

  it("uses a bottom sheet on narrow screens", async () => {
    setWide(false);
    render(<PasskeyOffer />);
    await offer();
    expect(await screen.findByTestId("passkey-offer-backdrop")).toBeTruthy();
  });

  it("asks for the password inline when registration requires it", async () => {
    vi.mocked(registerThisDevice).mockImplementation(async ({ requestPassword }) => {
      expect(await requestPassword({ incorrect: false })).toBe("s3nha");
      return { id: "p1" };
    });
    render(<PasskeyOffer />);
    await offer();
    fireEvent.click(await screen.findByRole("button", { name: /^Ativar / }));
    fireEvent.change(await screen.findByLabelText("Senha atual"), { target: { value: "s3nha" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("closes (without a permanent refusal) if the route becomes /checkout after it opened", async () => {
    render(<PasskeyOffer />);
    await offer();
    expect(await screen.findByRole("dialog")).toBeTruthy();
    window.history.pushState({}, "", "/checkout");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull(), { timeout: 2000 });
    expect(window.localStorage.getItem(offerDismissedKey("u1"))).toBeNull();
  });

  it("ending the session aborts the system ceremony and the in-flight activation loses its turn", async () => {
    const abort = vi.spyOn(WebAuthnAbortService, "cancelCeremony");
    let isCurrentFn;
    vi.mocked(registerThisDevice).mockImplementation(({ isCurrent }) => { isCurrentFn = isCurrent; return new Promise(() => {}); });
    render(<PasskeyOffer />);
    await offer();
    fireEvent.click(await screen.findByRole("button", { name: /^Ativar / }));
    await waitFor(() => expect(isCurrentFn).toBeTypeOf("function"));
    expect(isCurrentFn()).toBe(true);
    act(() => { markSessionEnded(); });
    expect(abort).toHaveBeenCalled();
    expect(isCurrentFn()).toBe(false);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a route change to /checkout aborts the ceremony too", async () => {
    const abort = vi.spyOn(WebAuthnAbortService, "cancelCeremony");
    let isCurrentFn;
    vi.mocked(registerThisDevice).mockImplementation(({ isCurrent }) => { isCurrentFn = isCurrent; return new Promise(() => {}); });
    render(<PasskeyOffer />);
    await offer();
    fireEvent.click(await screen.findByRole("button", { name: /^Ativar / }));
    await waitFor(() => expect(isCurrentFn).toBeTypeOf("function"));
    window.history.pushState({}, "", "/checkout");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull(), { timeout: 2000 });
    expect(abort).toHaveBeenCalled();
    expect(isCurrentFn()).toBe(false);
  });

  it("after an expired gesture shows 'Tocar para continuar' and resumes with the stored options", async () => {
    const ceremony = { challenge_id: "c1", options: {} };
    vi.mocked(registerThisDevice).mockRejectedValueOnce(Object.assign(new Error("x"), { name: "NotAllowedError", gestureLost: true, pendingCeremony: ceremony }));
    vi.mocked(resumeRegistration).mockResolvedValue({ id: "p1" });
    render(<PasskeyOffer />);
    await offer();
    fireEvent.click(await screen.findByRole("button", { name: /^Ativar / }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não deu para abrir a biometria. Toque de novo.");
    fireEvent.click(screen.getByRole("button", { name: "Tocar para continuar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(resumeRegistration).toHaveBeenCalledWith(ceremony, expect.any(Object));
    expect(registerThisDevice).toHaveBeenCalledTimes(1);
  });
});
