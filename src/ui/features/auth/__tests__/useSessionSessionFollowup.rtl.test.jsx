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
import { getCurrentUser, getMyOrganizations, login, logout } from "../../../data/sessionAdapter";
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
    expect(result.current.notice).toBe(SESSION_ENDED);
    expect(result.current.error).toBe("");
  });

  it("the auth-expired event (renewal refused) shows the same message", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "u", ent: true }));
    vi.mocked(getCurrentUser).mockResolvedValue(ENTITLED);
    const { result } = await mount();
    act(() => { window.dispatchEvent(new CustomEvent("fincla:auth-expired")); });
    expect(result.current.notice).toBe(SESSION_ENDED);
    expect(result.current.error).toBe("");
  });

  it("no stored token: no message at all", async () => {
    const { result } = await mount();
    expect(result.current.error).toBe("");
    expect(result.current.notice).toBe("");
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

  it("signing out and in again in the same tab, with a stale badge, renews again", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "u", ent: false }));
    vi.mocked(getCurrentUser).mockResolvedValue(ENTITLED);
    const { result } = await mount();
    expect(refreshAfterEntitlementChange).toHaveBeenCalledTimes(1);
    act(() => { result.current.signOut(); });
    localStorage.setItem("auth_token", tokenWith({ sub: "u", ent: false }));
    await act(async () => { await result.current.bootstrap(); });
    expect(refreshAfterEntitlementChange).toHaveBeenCalledTimes(2);
  });

  it("a renewal that ends the session stops the bootstrap: no organizations call, no second expiry", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "u", ent: false }));
    vi.mocked(getCurrentUser).mockResolvedValue(ENTITLED);
    // what announceExpired does: drops the token and tells the app (the listener below is the app's)
    vi.mocked(refreshAfterEntitlementChange).mockImplementation(async () => {
      localStorage.removeItem("auth_token");
      window.dispatchEvent(new CustomEvent("fincla:auth-expired"));
    });
    const expired = vi.fn();
    window.addEventListener("fincla:auth-expired", expired);
    const { result } = await mount();
    window.removeEventListener("fincla:auth-expired", expired);
    expect(getMyOrganizations).not.toHaveBeenCalled();
    expect(expired).toHaveBeenCalledTimes(1);
    expect(logout).not.toHaveBeenCalled();
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.notice).toBe(SESSION_ENDED);
  });

  it("a renewal that fails and leaves the storage empty ends the opening: not stuck loading, neutral notice", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "u", ent: false }));
    vi.mocked(getCurrentUser).mockResolvedValue(ENTITLED);
    vi.mocked(refreshAfterEntitlementChange).mockImplementation(async () => {
      localStorage.removeItem("auth_token");
      throw new Error("boom");
    });
    const { result } = await mount();
    expect(result.current.isBootstrapping).toBe(false);
    expect(result.current.notice).toBe(SESSION_ENDED);
    expect(result.current.isAuthenticated).toBe(false);
  });

  it("refreshAccess: the same failure resets the session with the notice", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "u", ent: true }));
    vi.mocked(getCurrentUser).mockResolvedValue(ENTITLED);
    const { result } = await mount();
    localStorage.setItem("auth_token", tokenWith({ sub: "u", ent: false }));
    vi.mocked(refreshAfterEntitlementChange).mockImplementation(async () => { localStorage.removeItem("auth_token"); });
    await act(async () => { await result.current.refreshAccess(); });
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.notice).toBe(SESSION_ENDED);
  });
});

describe("another person signed in on another tab", () => {
  const PERSON_Y = { id: "y", onboarding_completed: true, subscription: { status: "active", is_entitled: true } };
  it("restarts as the person in the storage, without the previous person's data, keeping the token", async () => {
    const x = tokenWith({ sub: "x", ent: true });
    localStorage.setItem("auth_token", x);
    vi.mocked(getCurrentUser).mockResolvedValue({ ...ENTITLED, id: "x" });
    vi.mocked(getMyOrganizations).mockResolvedValue({ organizations: [{ organization: { id: "org-x" }, role: "owner" }] });
    const { result } = await mount();
    expect(result.current.user.id).toBe("x");
    const y = tokenWith({ sub: "y", ent: true });
    localStorage.setItem("auth_token", y);
    let resolveY;
    vi.mocked(getCurrentUser).mockReturnValue(new Promise((resolve) => { resolveY = () => resolve(PERSON_Y); }));
    vi.mocked(getMyOrganizations).mockResolvedValue({ organizations: [{ organization: { id: "org-y" }, role: "owner" }] });
    act(() => { window.dispatchEvent(new CustomEvent("fincla:account-switched")); });
    // while Y loads, nothing of X is left in the state
    expect(result.current.user).toBeNull();
    expect(result.current.organizations).toEqual([]);
    expect(result.current.activeOrgId).toBeNull();
    await act(async () => { resolveY(); });
    await waitFor(() => expect(result.current.user?.id).toBe("y"));
    expect(result.current.activeOrgId).toBe("org-y");
    expect(result.current.organizations.map((o) => o.organization.id)).toEqual(["org-y"]);
    expect(localStorage.getItem("auth_token")).toBe(y);
    expect(logout).not.toHaveBeenCalled();
  });

  const deferred = () => {
    let resolve;
    const promise = new Promise((r) => { resolve = r; });
    return { promise, resolve };
  };

  it("a bootstrap of X still in flight never overwrites the state of Y that finished first", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "x", ent: true }));
    const slowX = deferred();
    vi.mocked(getCurrentUser).mockReturnValueOnce(slowX.promise);
    const hook = renderHook(() => useSession());
    // the other tab signed in as Y: this tab restarts
    localStorage.setItem("auth_token", tokenWith({ sub: "y", ent: true }));
    vi.mocked(getCurrentUser).mockResolvedValueOnce(PERSON_Y);
    vi.mocked(getMyOrganizations).mockResolvedValue({ organizations: [{ organization: { id: "org-y" }, role: "owner" }] });
    act(() => { window.dispatchEvent(new CustomEvent("fincla:account-switched")); });
    await waitFor(() => expect(hook.result.current.user?.id).toBe("y"));
    vi.mocked(getMyOrganizations).mockResolvedValue({ organizations: [{ organization: { id: "org-x" }, role: "owner" }] });
    await act(async () => { slowX.resolve({ ...ENTITLED, id: "x" }); });
    expect(hook.result.current.user.id).toBe("y");
    expect(hook.result.current.activeOrgId).toBe("org-y");
    expect(hook.result.current.organizations.map((o) => o.organization.id)).toEqual(["org-y"]);
  });

  it("a failing bootstrap of X that was superseded touches nothing (no logout, no reset over Y)", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "x", ent: true }));
    const slowX = deferred();
    vi.mocked(getCurrentUser).mockReturnValueOnce(slowX.promise);
    const hook = renderHook(() => useSession());
    localStorage.setItem("auth_token", tokenWith({ sub: "y", ent: true }));
    vi.mocked(getCurrentUser).mockResolvedValueOnce(PERSON_Y);
    act(() => { window.dispatchEvent(new CustomEvent("fincla:account-switched")); });
    await waitFor(() => expect(hook.result.current.user?.id).toBe("y"));
    await act(async () => { slowX.resolve(Promise.reject(httpError(401))); await Promise.resolve(); });
    expect(hook.result.current.user.id).toBe("y");
    expect(logout).not.toHaveBeenCalled();
  });

  it("signIn whose bootstrap was superseded resolves null and leaves the state alone", async () => {
    const slow = deferred();
    vi.mocked(login).mockImplementation(async () => { localStorage.setItem("auth_token", tokenWith({ sub: "x", ent: true })); });
    vi.mocked(getCurrentUser).mockReturnValueOnce(slow.promise);
    const hook = await mount();
    let outcome;
    act(() => { outcome = hook.result.current.signIn("a@b.c", "pw").then((value) => ({ value }), (error) => ({ error })); });
    await waitFor(() => expect(getCurrentUser).toHaveBeenCalledTimes(1));
    localStorage.setItem("auth_token", tokenWith({ sub: "y", ent: true }));
    vi.mocked(getCurrentUser).mockResolvedValueOnce(PERSON_Y);
    act(() => { window.dispatchEvent(new CustomEvent("fincla:account-switched")); });
    await waitFor(() => expect(hook.result.current.user?.id).toBe("y"));
    await act(async () => { slow.resolve({ ...ENTITLED, id: "x" }); });
    expect(await outcome).toEqual({ value: null });
    expect(hook.result.current.user.id).toBe("y");
    expect(hook.result.current.error).toBe("");
  });

  it("signing out while a bootstrap is in flight is not undone when it resolves", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "x", ent: true }));
    const slowX = deferred();
    vi.mocked(getCurrentUser).mockReturnValueOnce(slowX.promise);
    const hook = renderHook(() => useSession());
    act(() => { hook.result.current.signOut(); });
    await act(async () => { slowX.resolve({ ...ENTITLED, id: "x" }); });
    expect(hook.result.current.isAuthenticated).toBe(false);
    expect(hook.result.current.user).toBeNull();
  });

  it("a bootstrap of X held at the organizations call is superseded too", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "x", ent: true }));
    const slowOrgs = deferred();
    vi.mocked(getCurrentUser).mockResolvedValueOnce({ ...ENTITLED, id: "x" });
    vi.mocked(getMyOrganizations).mockReturnValueOnce(slowOrgs.promise);
    const hook = renderHook(() => useSession());
    await waitFor(() => expect(getMyOrganizations).toHaveBeenCalledTimes(1));
    localStorage.setItem("auth_token", tokenWith({ sub: "y", ent: true }));
    vi.mocked(getCurrentUser).mockResolvedValueOnce(PERSON_Y);
    vi.mocked(getMyOrganizations).mockResolvedValueOnce({ organizations: [{ organization: { id: "org-y" }, role: "owner" }] });
    act(() => { window.dispatchEvent(new CustomEvent("fincla:account-switched")); });
    await waitFor(() => expect(hook.result.current.user?.id).toBe("y"));
    await act(async () => { slowOrgs.resolve({ organizations: [{ organization: { id: "org-x" }, role: "owner" }] }); });
    expect(hook.result.current.user.id).toBe("y");
    expect(hook.result.current.activeOrgId).toBe("org-y");
  });

  it("a refreshAccess of X in flight during the switch never writes X into Y's session", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "x", ent: true }));
    vi.mocked(getCurrentUser).mockResolvedValueOnce({ ...ENTITLED, id: "x" });
    const hook = await mount();
    const slowX = deferred();
    vi.mocked(getCurrentUser).mockReturnValueOnce(slowX.promise);
    let refreshing;
    act(() => { refreshing = hook.result.current.refreshAccess(); });
    localStorage.setItem("auth_token", tokenWith({ sub: "y", ent: true }));
    vi.mocked(getCurrentUser).mockResolvedValueOnce(PERSON_Y);
    act(() => { window.dispatchEvent(new CustomEvent("fincla:account-switched")); });
    await waitFor(() => expect(hook.result.current.user?.id).toBe("y"));
    await act(async () => { slowX.resolve({ ...ENTITLED, id: "x" }); await refreshing; });
    expect(hook.result.current.user.id).toBe("y");
  });

  it("refreshMemberships of X that returns after the switch does not write", async () => {
    localStorage.setItem("auth_token", tokenWith({ sub: "x", ent: true }));
    vi.mocked(getCurrentUser).mockResolvedValueOnce({ ...ENTITLED, id: "x" });
    const hook = await mount();
    const slow = deferred();
    vi.mocked(getMyOrganizations).mockReturnValueOnce(slow.promise);
    let pending;
    act(() => { pending = hook.result.current.refreshMemberships(); });
    localStorage.setItem("auth_token", tokenWith({ sub: "y", ent: true }));
    vi.mocked(getCurrentUser).mockResolvedValueOnce(PERSON_Y);
    act(() => { window.dispatchEvent(new CustomEvent("fincla:account-switched")); });
    await waitFor(() => expect(hook.result.current.user?.id).toBe("y"));
    await act(async () => { slow.resolve({ organizations: [{ organization: { id: "c" }, membership: { role: "consultant" } }] }); await pending; });
    expect(hook.result.current.consultantMemberships).toEqual([]);
    expect(await pending).toBeNull();
  });
});
