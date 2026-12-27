// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { AxiosError } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../data/sessionAdapter", () => ({
  isAuthenticated: vi.fn(() => !!localStorage.getItem("auth_token")),
  getCurrentUser: vi.fn(),
  getMyOrganizations: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPasswordWithToken: vi.fn(),
  formatSessionApiError: vi.fn(() => "Token inválido"),
}));
vi.mock("../../../../pwa/push.js", () => ({ teardownPushOnLogout: vi.fn() }));
vi.mock("../../../../api/session", async (importOriginal) => ({
  ...(await importOriginal()),
  refreshAfterEntitlementChange: vi.fn(),
}));

import { refreshAfterEntitlementChange } from "../../../../api/session";
import { getCurrentUser, getMyOrganizations } from "../../../data/sessionAdapter";
import { teardownPushOnLogout } from "../../../../pwa/push.js";
import { useSession } from "../useSession.js";

const ENTITLED = { id: "u", onboarding_completed: true, subscription: { status: "active", is_entitled: true } };
const LOCKED = { id: "u", onboarding_completed: true, subscription: { status: "canceled", is_entitled: false } };
const httpError = (status) => new AxiosError("x", "ERR_BAD_RESPONSE", undefined, undefined, { status, data: { detail: "Token inválido" }, headers: {}, config: {} });
const tokenWith = (claims) => `h.${btoa(JSON.stringify(claims)).replace(/=+$/, "")}.s`;
const SESSION_ENDED = "Sua sessão terminou. Entre novamente para continuar.";

beforeEach(() => {
  localStorage.clear();
  vi.mocked(teardownPushOnLogout).mockResolvedValue(undefined);
  vi.mocked(getMyOrganizations).mockResolvedValue({ organizations: [] });
  vi.mocked(refreshAfterEntitlementChange).mockResolvedValue(undefined);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); localStorage.clear(); });

const mount = async () => {
  const hook = renderHook(() => useSession());
  await waitFor(() => expect(hook.result.current.isBootstrapping).toBe(false));
  return hook;
};

describe("bootstrap with a refused session", () => {
  it("401 with a stored token shows the friendly message, never the server detail", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "u", ent: true }));
    vi.mocked(getCurrentUser).mockRejectedValueOnce(httpError(401));
    const { result } = await mount();
    expect(result.current.error).toBe(SESSION_ENDED);
    expect(result.current.error).not.toContain("Token inválido");
  });

  it("the auth-expired event (renewal refused) shows the same message", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "u", ent: true }));
    vi.mocked(getCurrentUser).mockResolvedValue(ENTITLED);
    const { result } = await mount();
    act(() => { window.dispatchEvent(new CustomEvent("fincla:auth-expired")); });
    expect(result.current.error).toBe(SESSION_ENDED);
  });

  it("no stored token: no message at all", async () => {
    const { result } = await mount();
    expect(result.current.error).toBe("");
    expect(getCurrentUser).not.toHaveBeenCalled();
  });

  it.each([[403], [404]])("%s keeps the server message (a refusal with a reason, e.g. a blocked account)", async (status) => {
    localStorage.setItem("auth_token", tokenWith({ sub: "u", ent: true }));
    vi.mocked(getCurrentUser).mockRejectedValueOnce(httpError(status));
    const { result } = await mount();
    expect(result.current.error).toBe("Token inválido");
  });
});

describe("entitlement in the database but not in the badge", () => {
  it("bootstrap: user entitled and ent=false renews once, before loading the organizations", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "u", ent: false }));
    vi.mocked(getCurrentUser).mockResolvedValue(ENTITLED);
    const { result } = await mount();
    expect(refreshAfterEntitlementChange).toHaveBeenCalledTimes(1);
    expect(vi.mocked(refreshAfterEntitlementChange).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(getMyOrganizations).mock.invocationCallOrder[0]);
    expect(result.current.isAuthenticated).toBe(true);
  });

  it("ent=true does not renew", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "u", ent: true }));
    vi.mocked(getCurrentUser).mockResolvedValue(ENTITLED);
    await mount();
    expect(refreshAfterEntitlementChange).not.toHaveBeenCalled();
  });

  it("user without entitlement and ent=false does not renew (no divergence)", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "u", ent: false }));
    vi.mocked(getCurrentUser).mockResolvedValue(LOCKED);
    await mount();
    expect(refreshAfterEntitlementChange).not.toHaveBeenCalled();
  });

  it("a divergence that survives the renewal does not renew again in the same cycle", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "u", ent: false }));
    vi.mocked(getCurrentUser).mockResolvedValue(ENTITLED);
    const { result } = await mount();
    await act(async () => { await result.current.refreshAccess(); });
    await act(async () => { await result.current.refreshAccess(); });
    expect(refreshAfterEntitlementChange).toHaveBeenCalledTimes(1);
  });

  it("refreshAccess renews when the divergence appears later", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "u", ent: true }));
    vi.mocked(getCurrentUser).mockResolvedValue(ENTITLED);
    const { result } = await mount();
    localStorage.setItem("auth_token", tokenWith({ sub: "u", ent: false }));
    await act(async () => { await result.current.refreshAccess(); });
    expect(refreshAfterEntitlementChange).toHaveBeenCalledTimes(1);
  });

  it("a failing renewal does not break the screen", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "u", ent: false }));
    vi.mocked(getCurrentUser).mockResolvedValue(ENTITLED);
    vi.mocked(refreshAfterEntitlementChange).mockRejectedValue(new Error("boom"));
    const { result } = await mount();
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.error).toBe("");
  });
});
