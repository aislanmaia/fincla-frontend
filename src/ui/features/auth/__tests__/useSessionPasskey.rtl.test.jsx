// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../data/sessionAdapter", () => ({
  isAuthenticated: vi.fn(() => false),
  getCurrentUser: vi.fn(),
  getMyOrganizations: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPasswordWithToken: vi.fn(),
  formatSessionApiError: vi.fn((error) => String(error?.message ?? error)),
}));
vi.mock("../../../../pwa/push.js", () => ({ teardownPushOnLogout: vi.fn() }));

import { getCurrentUser, getMyOrganizations, isAuthenticated, login } from "../../../data/sessionAdapter";
import { PASSKEY_LOGIN_EVENT, PASSKEY_OFFER_EVENT } from "../../passkeys/passkeyEvents.js";
import { useSession } from "../useSession.js";

beforeEach(() => {
  vi.mocked(isAuthenticated).mockReturnValue(false);
  vi.mocked(getCurrentUser).mockResolvedValue({ id: "u1", onboarding_completed: true, subscription: { status: "active", is_entitled: true } });
  vi.mocked(getMyOrganizations).mockResolvedValue({ organizations: [] });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

async function mount() {
  const hook = renderHook(() => useSession());
  await waitFor(() => expect(hook.result.current.isBootstrapping).toBe(false));
  return hook;
}

describe("useSession — passkeys", () => {
  it("a passkey login (token already stored) loads the session, without offering the passkey again", async () => {
    const offers = vi.fn();
    window.addEventListener(PASSKEY_OFFER_EVENT, offers);
    const { result } = await mount();
    expect(result.current.isAuthenticated).toBe(false);
    vi.mocked(isAuthenticated).mockReturnValue(true);
    act(() => { window.dispatchEvent(new CustomEvent(PASSKEY_LOGIN_EVENT)); });
    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
    expect(result.current.user.id).toBe("u1");
    expect(offers).not.toHaveBeenCalled();
    window.removeEventListener(PASSKEY_OFFER_EVENT, offers);
  });

  it("the generic signIn (checkout, consent) never announces the offer: only the login screen does", async () => {
    const offers = vi.fn();
    window.addEventListener(PASSKEY_OFFER_EVENT, offers);
    vi.mocked(login).mockImplementation(async () => { vi.mocked(isAuthenticated).mockReturnValue(true); });
    const { result } = await mount();
    await act(async () => { await result.current.signIn("a@b.c", "pw"); });
    expect(result.current.isAuthenticated).toBe(true);
    expect(offers).not.toHaveBeenCalled();
    window.removeEventListener(PASSKEY_OFFER_EVENT, offers);
  });
});
