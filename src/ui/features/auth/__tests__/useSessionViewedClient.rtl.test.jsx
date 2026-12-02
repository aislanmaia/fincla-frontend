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

import { getCurrentUser, getMyOrganizations, isAuthenticated } from "../../../data/sessionAdapter";
import { VIEWED_CLIENT_KEY, viewedClientStore } from "../../clientView/viewedClientStore.js";
import { readStoredActiveOrg } from "../../dashboard/dashboardShape.js";
import { useSession } from "../useSession.js";

const ACTIVE = "fincla_active_org_id";
const entry = (id, role) => ({ organization: { id, name: id }, membership: { id: `m-${id}`, role } });
const user = { id: "u", is_consultant: true, onboarding_completed: true, subscription: { status: "active", is_entitled: true, features: ["multi_org_dashboard"] } };
const locked = { ...user, subscription: { status: "past_due", is_entitled: false } };
const choice = { organizationId: "cli", clientName: "Camila", origin: "portfolio" };
const stored = () => window.sessionStorage.getItem(VIEWED_CLIENT_KEY);

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  viewedClientStore.clear();
  vi.mocked(isAuthenticated).mockReturnValue(true);
  vi.mocked(getCurrentUser).mockResolvedValue(user);
  vi.mocked(getMyOrganizations).mockResolvedValue({ organizations: [entry("own", "owner"), entry("cli", "consultant")] });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

async function mount() {
  const hook = renderHook(() => useSession());
  await waitFor(() => expect(hook.result.current.isBootstrapping).toBe(false));
  return hook;
}

describe("useSession — the client chosen in this tab", () => {
  it("keeps consultant memberships apart: the personal list does not change", async () => {
    const { result } = await mount();
    expect(result.current.organizations.map((o) => o.organization.id)).toEqual(["own"]);
    expect(result.current.consultantMemberships.map((o) => o.organization.id)).toEqual(["cli"]);
    expect(result.current.viewedClient).toBeNull();
  });

  it("R2: restores the choice of the tab on reload; the skeleton takes the client's shape", async () => {
    viewedClientStore.write(choice);
    window.localStorage.setItem(ACTIVE, "own");
    expect(readStoredActiveOrg()).toBe("cli");
    const { result } = await mount();
    expect(result.current.viewedClient).toEqual(choice);
    viewedClientStore.clear();
    expect(readStoredActiveOrg()).toBe("own");
  });

  it("R3: bootstrap and refresh in the client view do not write fincla_active_org_id", async () => {
    viewedClientStore.write(choice);
    window.localStorage.setItem(ACTIVE, "untouched");
    const writes = vi.spyOn(Storage.prototype, "setItem");
    const removals = vi.spyOn(Storage.prototype, "removeItem");
    const { result } = await mount();
    await act(() => result.current.refreshAccess());
    expect([...writes.mock.calls, ...removals.mock.calls].map(([key]) => key)).not.toContain(ACTIVE);
    expect(window.localStorage.getItem(ACTIVE)).toBe("untouched");
    writes.mockRestore();
    removals.mockRestore();
  });

  it("without a choice the personal organization is written as before", async () => {
    await mount();
    expect(window.localStorage.getItem(ACTIVE)).toBe("own");
  });

  it.each([
    ["logout", async (result) => act(() => result.current.signOut())],
    ["expired session", async () => act(() => { window.dispatchEvent(new CustomEvent("fincla:auth-expired")); })],
    ["subscription locked on refresh", async (result) => {
      vi.mocked(getCurrentUser).mockResolvedValue(locked);
      await act(() => result.current.refreshAccess());
    }],
  ])("R7: %s clears the choice", async (_label, end) => {
    viewedClientStore.write(choice);
    const { result } = await mount();
    await end(result);
    expect(result.current.viewedClient).toBeNull();
    expect(stored()).toBeNull();
    expect(result.current.consultantMemberships.length === 0 || result.current.isAuthenticated).toBe(true);
  });

  it.each([
    ["locked at bootstrap", () => vi.mocked(getCurrentUser).mockResolvedValue(locked)],
    ["no token", () => vi.mocked(isAuthenticated).mockReturnValue(false)],
    ["bootstrap failure", () => vi.mocked(getCurrentUser).mockRejectedValue(new Error("boom"))],
  ])("R7: %s clears the choice", async (_label, arrange) => {
    viewedClientStore.write(choice);
    arrange();
    const { result } = await mount();
    expect(result.current.viewedClient).toBeNull();
    expect(stored()).toBeNull();
  });

  it("refreshMemberships() returns and keeps the fresh client list, without touching the personal one", async () => {
    const { result } = await mount();
    vi.mocked(getMyOrganizations).mockResolvedValue({ organizations: [entry("new", "consultant")] });
    let fresh;
    await act(async () => { fresh = await result.current.refreshMemberships(); });
    expect(fresh.map((o) => o.organization.id)).toEqual(["new"]);
    expect(result.current.consultantMemberships).toEqual(fresh);
    expect(result.current.organizations.map((o) => o.organization.id)).toEqual(["own"]);
  });
});
