// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../api/organizations", () => ({
  getMyOrganizations: vi.fn(), getOrganizationMembers: vi.fn(), listOrganizationInvitations: vi.fn(), removeMember: vi.fn(), cancelOrganizationInvitation: vi.fn(),
}));
vi.mock("../../../../api/whatsappConnections", () => ({ listWhatsAppConnections: vi.fn(), unlinkWhatsAppPhone: vi.fn() }));
vi.mock("../../../data/sessionAdapter", () => ({
  isAuthenticated: vi.fn(() => false), getCurrentUser: vi.fn(), getMyOrganizations: vi.fn(), login: vi.fn(), logout: vi.fn(),
  requestPasswordReset: vi.fn(), resetPasswordWithToken: vi.fn(), formatSessionApiError: vi.fn((e) => String(e?.message ?? e)),
}));
vi.mock("../../../../pwa/push.js", () => ({ teardownPushOnLogout: vi.fn() }));

import { getMyOrganizations, listOrganizationInvitations, getOrganizationMembers } from "../../../../api/organizations";
import { listWhatsAppConnections } from "../../../../api/whatsappConnections";
import { getCurrentUser, getMyOrganizations as getMyOrgsSession, isAuthenticated, resetPasswordWithToken } from "../../../data/sessionAdapter";
import { useSession } from "../../auth/useSession.js";
import { PendingAccessReview } from "../PendingAccessReview.jsx";
import { hasPendingAccessReview } from "../accessReviewPending.js";

const me = { id: "u1" };
beforeEach(() => {
  localStorage.clear();
  vi.mocked(getMyOrganizations).mockResolvedValue({ total: 1, organizations: [{ organization: { id: "o1", name: "Casa Ana" }, membership: { id: "m", role: "owner" } }] });
  vi.mocked(getOrganizationMembers).mockResolvedValue({ organization: { id: "o1", name: "x" }, total_members: 0, members: [] });
  vi.mocked(listOrganizationInvitations).mockResolvedValue({ total: 0, invitations: [] });
  vi.mocked(listWhatsAppConnections).mockResolvedValue({ total: 1, connections: [{ id: "c1", user_id: "u1", organization_id: "o1", phone_number: "+5585999990000", is_active: true, connected_at: "" }] });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("pending access review after a password reset", () => {
  it("a successful reset marks the device, and the review shows after the next login only once", async () => {
    vi.mocked(resetPasswordWithToken).mockResolvedValue(undefined);
    vi.mocked(isAuthenticated).mockReturnValue(false);
    vi.mocked(getCurrentUser).mockResolvedValue({ id: "u1", onboarding_completed: true });
    vi.mocked(getMyOrgsSession).mockResolvedValue({ organizations: [] });
    const { result } = renderHook(() => useSession());
    await waitFor(() => expect(result.current.isBootstrapping).toBe(false));
    expect(hasPendingAccessReview()).toBe(false);
    await act(async () => { await result.current.resetPasswordWithToken("tok", "Nova-senha-1"); });
    expect(hasPendingAccessReview()).toBe(true);

    // Not logged in yet: nothing shows and the mark stays.
    const first = render(<PendingAccessReview user={null} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(hasPendingAccessReview()).toBe(true);
    first.unmount();

    // Next login on this device: shows, and the mark is gone.
    const second = render(<PendingAccessReview user={me} />);
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(hasPendingAccessReview()).toBe(false);
    second.unmount();

    // A later session on the same device: does not show again.
    render(<PendingAccessReview user={me} />);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a failed reset leaves no mark", async () => {
    vi.mocked(resetPasswordWithToken).mockRejectedValue(new Error("expirou"));
    vi.mocked(isAuthenticated).mockReturnValue(false);
    const { result } = renderHook(() => useSession());
    await waitFor(() => expect(result.current.isBootstrapping).toBe(false));
    await act(async () => { await result.current.resetPasswordWithToken("tok", "x").catch(() => {}); });
    expect(hasPendingAccessReview()).toBe(false);
  });
});
