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
const TITLE = "Entre com a sua biometria";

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
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByTestId("passkey-offer-backdrop"));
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
    fireEvent.click(screen.getByTestId("passkey-offer-backdrop"));
    expect(screen.getByRole("button", { name: "Agora não" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Fechar" })).toBeDisabled();
    expect(screen.getByRole("dialog")).toBeTruthy();
    await act(async () => { finish({ id: "p1" }); });
    expect(await screen.findByText("Pronto! Biometria ativada")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Entendi" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    // Activated on this device: remembered (not offered again), same flag as a refusal.
    expect(window.localStorage.getItem(offerDismissedKey("u1"))).toBe("1");
  });

  it("shows once after a password login and 'Agora não' persists per user", async () => {
    render(<PasskeyOffer />);
    await offer();
    expect(await screen.findByRole("dialog", { name: TITLE })).toBeTruthy();
    expect(screen.getByText(/Sem digitar senha\./)).toBeTruthy();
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
    await screen.findByText("Pronto! Biometria ativada");
    expect(window.localStorage.getItem(offerDismissedKey("u1"))).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: "Entendi" }));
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

  it("activating registers the device and shows the success state; 'Entendi' closes", async () => {
    vi.mocked(registerThisDevice).mockResolvedValue({ id: "p1" });
    render(<PasskeyOffer />);
    await offer();
    fireEvent.click(await screen.findByRole("button", { name: /^Ativar / }));
    await screen.findByText("Pronto! Biometria ativada");
    fireEvent.click(screen.getByRole("button", { name: "Entendi" }));
    expect(screen.queryByRole("dialog")).toBeNull();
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
    expect(await screen.findByText("Pronto! Biometria ativada")).toBeTruthy();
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
    expect(await screen.findByText("Pronto! Biometria ativada")).toBeTruthy();
    expect(resumeRegistration).toHaveBeenCalledWith(ceremony, expect.any(Object));
    expect(registerThisDevice).toHaveBeenCalledTimes(1);
  });
});

const ANDROID_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36";
const IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
const withUa = (ua) => vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(ua);
const withScreen = (w, h) => { vi.spyOn(window.screen, "width", "get").mockReturnValue(w); vi.spyOn(window.screen, "height", "get").mockReturnValue(h); };
const withIphone = () => { withUa(IPHONE_UA); withScreen(390, 844); };
const openNarrow = async (email = "camila@email.com") => {
  setWide(false);
  render(<PasskeyOffer />);
  await offer("u1", { email });
  await screen.findByRole("dialog");
};

describe("PasskeyOffer flow D states", () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it("invite copy on Android (digital)", async () => {
    withUa(ANDROID_UA);
    await openNarrow();
    expect(screen.getByRole("dialog", { name: "Entre com a sua digital" })).toBeTruthy();
    expect(screen.getByText(/Na próxima vez, é só encostar o dedo\./)).toBeTruthy();
    expect(screen.getByText("Mais rápido.")).toBeTruthy();
    expect(screen.getByText("Sua digital fica no celular.")).toBeTruthy();
    expect(screen.getByText("A senha continua valendo.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ativar digital" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Agora não" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Fechar" })).toBeEnabled();
  });

  it("invite copy on iPhone (Face ID)", async () => {
    withIphone();
    await openNarrow();
    expect(screen.getByRole("dialog", { name: "Entre com o Face ID" })).toBeTruthy();
    expect(screen.getByText(/é só olhar para o iPhone/)).toBeTruthy();
    expect(screen.getByText("Seu rosto fica no iPhone.")).toBeTruthy();
    expect(screen.getByText(/Um olhar e você já está dentro\./)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ativar Face ID" })).toBeTruthy();
  });

  it.each([
    [ANDROID_UA, "Ativando sua digital…", /Encoste o dedo no leitor quando/],
    [IPHONE_UA, "Ativando o Face ID…", /Olhe para o iPhone/],
  ])("tap goes to 'ativando' immediately with controls disabled (%#)", async (ua, title, text) => {
    withUa(ua);
    withScreen(390, 844);
    vi.mocked(registerThisDevice).mockReturnValue(new Promise(() => {}));
    await openNarrow();
    fireEvent.click(screen.getByRole("button", { name: /^Ativar / }));
    const dialog = screen.getByRole("dialog", { name: title });
    expect(dialog).toHaveAttribute("aria-busy", "true");
    expect(dialog).toHaveTextContent(text);
    expect(screen.getByRole("button", { name: "Ativando…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Agora não" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Fechar" })).toBeDisabled();
    expect(screen.getByTestId("passkey-offer-bullets")).toHaveStyle({ opacity: "0.45" });
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByTestId("passkey-offer-backdrop"));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it.each([
    [ANDROID_UA, "Pronto! Digital ativada", "Entrar com digital", "Encoste o dedo no leitor. Pronto."],
    [IPHONE_UA, "Pronto! Face ID ativado", "Entrar com Face ID", "Olhe para o iPhone. Pronto."],
  ])("success state shows the login preview and guidance (%#)", async (ua, title, login, step) => {
    withUa(ua);
    withScreen(390, 844);
    vi.mocked(registerThisDevice).mockResolvedValue({ id: "p1" });
    await openNarrow("camila@email.com");
    fireEvent.click(screen.getByRole("button", { name: /^Ativar / }));
    expect(await screen.findByRole("dialog", { name: title })).toBeTruthy();
    expect(screen.getByText("Da próxima vez, entre assim:")).toBeTruthy();
    const preview = screen.getByTestId("passkey-offer-preview");
    expect(preview).toHaveTextContent("camila@email.com");
    expect(preview).toHaveTextContent(login);
    expect(preview).toHaveTextContent("novo");
    expect(preview).toHaveTextContent("ou entrar com a senha");
    expect(screen.getByText(step)).toBeTruthy();
    expect(screen.getByText("Para ver ou remover, vá em Mais › Perfil.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Entendi" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Fechar" })).toBeNull();
  });

  it.each([
    [ANDROID_UA, "Sua digital não foi salva e nada mudou na sua conta.", "Ativando sua digital…"],
    [IPHONE_UA, "Seu Face ID não foi salvo e nada mudou na sua conta.", "Ativando o Face ID…"],
  ])("network error shows 'erro' and 'Tentar de novo' works (%#)", async (ua, text, _busy) => {
    withUa(ua);
    withScreen(390, 844);
    vi.mocked(registerThisDevice).mockRejectedValueOnce(Object.assign(new Error("Network Error"), { name: "AxiosError" }));
    await openNarrow();
    fireEvent.click(screen.getByRole("button", { name: /^Ativar / }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Sem conexão ou erro no nosso sistema. Verifique a internet e tente de novo.");
    expect(screen.getByRole("dialog", { name: "Não deu para ativar agora" })).toHaveTextContent(text);
    expect(screen.getByTestId("passkey-offer-bullets")).toHaveStyle({ opacity: "1" });
    expect(screen.getByRole("button", { name: "Agora não" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Fechar" })).toBeEnabled();
    expect(window.localStorage.getItem(offerDismissedKey("u1"))).toBeNull();

    vi.mocked(registerThisDevice).mockResolvedValueOnce({ id: "p1" });
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(screen.getByRole("dialog").textContent).toMatch(/Pronto!/));
    expect(registerThisDevice).toHaveBeenCalledTimes(2);
  });

  it.each(["NotAllowedError", "AbortError"])("%s from the system prompt goes back to the invite with no error", async (name) => {
    vi.mocked(registerThisDevice).mockRejectedValueOnce(Object.assign(new Error("x"), { name }));
    await openNarrow();
    fireEvent.click(screen.getByRole("button", { name: /^Ativar / }));
    await waitFor(() => expect(screen.getByRole("dialog", { name: TITLE })).toBeTruthy());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: /^Ativar / })).toBeEnabled();
  });

  it("a 429 shows the too-many-attempts message in the error state", async () => {
    const error = Object.assign(new Error("429"), { isAxiosError: true, response: { status: 429, data: {}, headers: {} } });
    vi.mocked(registerThisDevice).mockRejectedValueOnce(error);
    await openNarrow();
    fireEvent.click(screen.getByRole("button", { name: /^Ativar / }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Muitas tentativas seguidas");
  });

  it("reauth: cancelling the password prompt returns to the invite quietly", async () => {
    vi.mocked(registerThisDevice).mockImplementation(async ({ requestPassword }) => {
      const password = await requestPassword({ incorrect: false });
      if (password == null) throw Object.assign(new Error("cancelled"), { name: "AbortError" });
    });
    await openNarrow();
    fireEvent.click(screen.getByRole("button", { name: /^Ativar / }));
    fireEvent.change(await screen.findByLabelText("Senha atual"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.getByRole("dialog", { name: TITLE })).toBeTruthy());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("iPhone SE (small screen) gets the Touch ID copy across the states", async () => {
    withUa(IPHONE_UA);
    withScreen(375, 667);
    vi.mocked(registerThisDevice).mockResolvedValue({ id: "p1" });
    await openNarrow();
    expect(screen.getByRole("dialog", { name: "Entre com o Touch ID" })).toBeTruthy();
    expect(screen.getByText(/Na próxima vez, é só encostar o dedo\./)).toBeTruthy();
    expect(screen.getByText("Sua digital fica no iPhone.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ativar Touch ID" }));
    expect(await screen.findByRole("dialog", { name: "Pronto! Touch ID ativado" })).toBeTruthy();
    expect(screen.getByText("Encoste o dedo no botão. Pronto.")).toBeTruthy();
    expect(screen.getByTestId("passkey-offer-preview")).toHaveTextContent("Entrar com Touch ID");
  });

  it("iPad / unknown Apple device gets the 'Face ID ou Touch ID' copy", async () => {
    withUa("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1");
    withScreen(820, 1180);
    vi.mocked(registerThisDevice).mockReturnValue(new Promise(() => {}));
    await openNarrow();
    expect(screen.getByRole("dialog", { name: "Entre com Face ID ou Touch ID" })).toBeTruthy();
    expect(screen.getByText("Na próxima vez, entre sem digitar senha.")).toBeTruthy();
    expect(screen.getByText("Seu rosto ou digital fica no aparelho.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ativar" }));
    expect(screen.getByRole("dialog", { name: "Ativando…" })).toHaveTextContent("Confirme quando o aparelho pedir.");
  });

  it("keeps focus inside the dialog, restores it to the opener on close, and shows no focus ring until the keyboard is used", async () => {
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();
    await openNarrow();
    const dialog = screen.getByRole("dialog");
    expect(dialog.contains(document.activeElement)).toBe(true);
    const last = screen.getByRole("button", { name: "Agora não" });
    last.focus();
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    document.dispatchEvent(tab);
    expect(dialog.contains(document.activeElement)).toBe(true);
    const root = screen.getByTestId("passkey-offer-root");
    expect(root.classList.contains("fp-kb")).toBe(true);
    fireEvent.pointerDown(document.body);
    expect(root.classList.contains("fp-kb")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it("has the reduced-motion rules and the animation classes", async () => {
    vi.mocked(registerThisDevice).mockReturnValue(new Promise(() => {}));
    await openNarrow();
    const css = document.querySelector("[data-testid='passkey-offer-root'] style").textContent;
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*\.fp-wave\{animation:none!important;opacity:\.15!important\}/);
    expect(css).toMatch(/\.fp-core,\.fp-glow/);
    expect(css).toMatch(/\.fp-sheet button\{outline:none\}/);
    expect(css).toMatch(/\.fp-kb \.fp-sheet button:focus-visible/);
    expect(document.querySelectorAll(".fp-wave")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: /^Ativar / }));
    expect(document.querySelectorAll(".fp-spin").length).toBeGreaterThan(0);
  });
});
