// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../data/sessionAdapter", () => ({
  isAuthenticated: vi.fn(() => true),
  getCurrentUser: vi.fn(),
  getMyOrganizations: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPasswordWithToken: vi.fn(),
  formatSessionApiError: vi.fn((error) => String(error?.message ?? error)),
}));
vi.mock("../../../../pwa/push.js", () => ({ teardownPushOnLogout: vi.fn() }));

import { getCurrentUser, getMyOrganizations, logout } from "../../../data/sessionAdapter";
import { teardownPushOnLogout } from "../../../../pwa/push.js";
import { AxiosError } from "axios";
import { useSession } from "../useSession.js";

const httpError = (status) => new AxiosError("x", "ERR_BAD_RESPONSE", undefined, undefined, { status, data: {}, headers: {}, config: {} });

beforeEach(() => {
  vi.mocked(getCurrentUser).mockResolvedValue({ id: "u", onboarding_completed: true, subscription: { status: "active", is_entitled: true } });
  vi.mocked(getMyOrganizations).mockResolvedValue({ organizations: [] });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

async function mount() {
  const hook = renderHook(() => useSession());
  await waitFor(() => expect(hook.result.current.isBootstrapping).toBe(false));
  return hook;
}

describe("useSession — push on logout", () => {
  it("tears down push BEFORE the token is removed", async () => {
    vi.mocked(teardownPushOnLogout).mockResolvedValue(undefined);
    const { result } = await mount();
    act(() => result.current.signOut());
    expect(teardownPushOnLogout).toHaveBeenCalledOnce();
    expect(vi.mocked(teardownPushOnLogout).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(logout).mock.invocationCallOrder[0]);
  });

  it("does not block or break the logout when teardown rejects", async () => {
    vi.mocked(teardownPushOnLogout).mockImplementation(() => Promise.reject(new Error("boom")));
    const { result } = await mount();
    act(() => result.current.signOut());
    expect(logout).toHaveBeenCalledOnce();
    expect(result.current.isAuthenticated).toBe(false);
  });

  it("tears down push when the session expires (401) without Sair", async () => {
    vi.mocked(teardownPushOnLogout).mockResolvedValue(undefined);
    const { result } = await mount();
    act(() => { window.dispatchEvent(new CustomEvent("fincla:auth-expired")); });
    expect(teardownPushOnLogout).toHaveBeenCalledOnce();
    expect(result.current.isAuthenticated).toBe(false);
  });

  it("tears down push BEFORE the token is removed when the bootstrap fails", async () => {
    vi.mocked(teardownPushOnLogout).mockResolvedValue(undefined);
    vi.mocked(getCurrentUser).mockRejectedValue(httpError(401));
    await mount();
    expect(teardownPushOnLogout).toHaveBeenCalledOnce();
    expect(vi.mocked(teardownPushOnLogout).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(logout).mock.invocationCallOrder[0]);
  });
});
