// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useRouterState: ({ select }) => select({ location: { pathname: "/profile/organization" } }),
}));
vi.mock("../../features/organization/useOrganizationMembersData.js", () => ({
  useOrganizationMembersData: () => ({
    loading: false, error: "", invitations: [], totalMembers: 3, refresh: vi.fn(), inviteByEmails: vi.fn(), cancelInvite: vi.fn(), resendInvite: vi.fn(), removeOrgMember: vi.fn(),
    members: [
      { membership_id: "1", user_id: "u-beto-0001", role: "member", created_at: "", first_name: "Beto", last_name: "Souza", email: "beto@x.com" },
      { membership_id: "2", user_id: "u-cris-0002", role: "member", created_at: "", first_name: null, last_name: null, email: "cris@x.com" },
      { membership_id: "3", user_id: "u-dani-0003", role: "member", created_at: "", first_name: null, last_name: null, email: null },
    ],
  }),
}));
vi.mock("../../../api/whatsappConnections", () => ({ listWhatsAppConnections: vi.fn().mockResolvedValue({ total: 0, connections: [] }), linkWhatsAppPhone: vi.fn(), unlinkWhatsAppPhone: vi.fn(), getAssistantInfo: vi.fn().mockResolvedValue({}) }));

vi.mock("../../../api/passkeys", () => ({ listPasskeys: vi.fn().mockResolvedValue([]), deletePasskey: vi.fn() }));
vi.mock("../../../api/auth", () => ({ changePassword: vi.fn() }));

import { ConfiguracoesPage } from "../ConfiguracoesPage.jsx";

beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("ConfiguracoesPage: members tab", () => {
  it("shows name and e-mail when the server sends them, and the old text when it does not", () => {
    render(<ConfiguracoesPage currentUser={{ id: "me", first_name: "Ana", email: "ana@x.com", role: "owner", subscription: { plan: "pro" } }} organizationId="o1" dataMode="live" />);
    expect(screen.getByText("Beto Souza")).toBeTruthy();
    expect(screen.getByText("beto@x.com")).toBeTruthy();
    expect(screen.getByText("cris@x.com")).toBeTruthy();
    expect(screen.getByText(/Participante \(u-dani-0/)).toBeTruthy();
    expect(screen.getByText("ID u-dani-0003")).toBeTruthy();
    expect(screen.queryByText(/Participante \(u-beto/)).toBeNull();
  });
});
