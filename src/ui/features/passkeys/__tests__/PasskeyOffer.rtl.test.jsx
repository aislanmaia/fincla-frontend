// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../api/passkeys", () => ({ listPasskeys: vi.fn() }));
vi.mock("../passkeyActions.js", async (orig) => ({ ...(await orig()), registerThisDevice: vi.fn() }));
vi.mock("../passkeyPlatform.js", async (orig) => ({ ...(await orig()), hasPlatformAuthenticator: vi.fn() }));

import { listPasskeys } from "../../../../api/passkeys";
import { registerThisDevice } from "../passkeyActions.js";
import { PASSKEY_OFFER_EVENT } from "../passkeyEvents.js";
import { hasPlatformAuthenticator } from "../passkeyPlatform.js";
import { PasskeyOffer, offerDismissedKey } from "../PasskeyOffer.jsx";

const offer = (userId = "u1") => act(async () => { window.dispatchEvent(new CustomEvent(PASSKEY_OFFER_EVENT, { detail: { userId } })); });
const TITLE = "Entrar mais rápido da próxima vez?";

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  vi.mocked(hasPlatformAuthenticator).mockResolvedValue(true);
  vi.mocked(listPasskeys).mockResolvedValue([]);
});
afterEach(cleanup);

describe("PasskeyOffer", () => {
  it("shows once after a password login and 'Agora não' persists per user", async () => {
    render(<PasskeyOffer />);
    await offer();
    expect(await screen.findByRole("dialog", { name: TITLE })).toBeTruthy();
    expect(screen.getByText(/para entrar no Fincla sem digitar a senha/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Agora não" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.localStorage.getItem(offerDismissedKey("u1"))).toBe("1");

    listPasskeys.mockClear();
    await offer();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(listPasskeys).not.toHaveBeenCalled();

    // another user on the same device is still offered
    await offer("u2");
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  it("does not show when the account already has a passkey", async () => {
    vi.mocked(listPasskeys).mockResolvedValue([{ id: "p1" }]);
    render(<PasskeyOffer />);
    await offer();
    await waitFor(() => expect(listPasskeys).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not show without a platform authenticator (and does not ask the backend)", async () => {
    vi.mocked(hasPlatformAuthenticator).mockResolvedValue(false);
    render(<PasskeyOffer />);
    await offer();
    await waitFor(() => expect(hasPlatformAuthenticator).toHaveBeenCalled());
    expect(listPasskeys).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not show when listing fails", async () => {
    vi.mocked(listPasskeys).mockRejectedValue(new Error("x"));
    render(<PasskeyOffer />);
    await offer();
    await waitFor(() => expect(listPasskeys).toHaveBeenCalled());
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
    window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    render(<PasskeyOffer />);
    await offer();
    expect(await screen.findByTestId("passkey-offer-backdrop")).toBeTruthy();
    delete window.matchMedia;
  });
});
