// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useRouterState: ({ select }) => select({ location: { pathname: "/profile/account" } }),
}));
vi.mock("../../../api/auth", () => ({ changePassword: vi.fn() }));
vi.mock("../../../api/organizations", () => ({ getMyOrganizations: vi.fn(), getOrganizationMembers: vi.fn(), listOrganizationInvitations: vi.fn(), removeMember: vi.fn(), cancelOrganizationInvitation: vi.fn() }));
vi.mock("../../../api/whatsappConnections", () => ({ listWhatsAppConnections: vi.fn(), unlinkWhatsAppPhone: vi.fn(), linkWhatsAppPhone: vi.fn(), getAssistantInfo: vi.fn().mockResolvedValue({}) }));
vi.mock("../../../api/passkeys", () => ({ listPasskeys: vi.fn(), deletePasskey: vi.fn() }));

import { changePassword } from "../../../api/auth";
import { getMyOrganizations, getOrganizationMembers, listOrganizationInvitations } from "../../../api/organizations";
import { listWhatsAppConnections } from "../../../api/whatsappConnections";
import { listPasskeys } from "../../../api/passkeys";
import { ConfiguracoesPage } from "../ConfiguracoesPage.jsx";

const user = { first_name: "Ana", last_name: "Lima", email: "ana@x.com", role: "owner", subscription: { plan: "pro" } };
const NOTE = "Ao trocar a senha, as biometrias cadastradas são removidas e precisam ser ativadas de novo.";

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  window.PublicKeyCredential = function PublicKeyCredential() {};
  vi.mocked(listPasskeys).mockResolvedValue([{ id: "p1", name: "iPhone", created_at: "2026-03-05T12:00:00Z", last_used_at: null }]);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); delete window.PublicKeyCredential; });

describe("ConfiguracoesPage: change password and biometrics", () => {
  it("warns that biometrics are removed, and rereads the list after a successful change", async () => {
    vi.mocked(changePassword).mockResolvedValue({});
    render(<ConfiguracoesPage currentUser={user} />);
    await screen.findByText("iPhone");
    expect(screen.queryByText(NOTE)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Alterar Senha/ }));
    expect(screen.getByText(NOTE)).toBeTruthy();

    const [atual, nova, conf] = document.querySelectorAll("input[type='password']");
    fireEvent.change(atual, { target: { value: "antiga" } });
    fireEvent.change(nova, { target: { value: "nova-senha-1" } });
    fireEvent.change(conf, { target: { value: "nova-senha-1" } });
    vi.mocked(listPasskeys).mockResolvedValue([]);
    fireEvent.click(screen.getByRole("button", { name: "Salvar senha" }));

    await waitFor(() => expect(changePassword).toHaveBeenCalledWith("antiga", "nova-senha-1"));
    expect(await screen.findByText("Nenhum aparelho cadastrado ainda.")).toBeTruthy();
    expect(screen.queryByText("iPhone")).toBeNull();
  });
});

describe("ConfiguracoesPage: access review after a password change", () => {
  it("opens the review with phones, members and invites right after a successful change", async () => {
    vi.mocked(changePassword).mockResolvedValue({});
    vi.mocked(getMyOrganizations).mockResolvedValue({ total: 1, organizations: [{ organization: { id: "o1", name: "Casa Ana" }, membership: { id: "m", role: "owner" } }] });
    vi.mocked(listWhatsAppConnections).mockResolvedValue({ total: 1, connections: [{ id: "c1", user_id: "u1", organization_id: "o1", phone_number: "+5585999990000", is_active: true, connected_at: "" }] });
    vi.mocked(getOrganizationMembers).mockResolvedValue({ organization: { id: "o1", name: "Casa Ana" }, total_members: 1, members: [{ membership_id: "x", user_id: "u-spouse", role: "member", created_at: "" }] });
    vi.mocked(listOrganizationInvitations).mockResolvedValue({ total: 1, invitations: [{ id: "i1", email: "novo@x.com", organization_id: "o1", status: "pending" }] });
    render(<ConfiguracoesPage currentUser={{ ...user, id: "u1" }} />);
    await screen.findByText("iPhone");
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Alterar Senha/ }));
    const [atual, nova, conf] = document.querySelectorAll("input[type='password']");
    fireEvent.change(atual, { target: { value: "antiga" } });
    fireEvent.change(nova, { target: { value: "nova-senha-1" } });
    fireEvent.change(conf, { target: { value: "nova-senha-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar senha" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.getByText("+5585999990000")).toBeTruthy();
    expect(screen.getByText(/Participante \(u-spouse/)).toBeTruthy();
    expect(screen.getByText("novo@x.com")).toBeTruthy();
  });

  it("closing the review rereads phones, members and invites so the Profile does not show removed items as active", async () => {
    vi.mocked(changePassword).mockResolvedValue({});
    vi.mocked(getMyOrganizations).mockResolvedValue({ total: 1, organizations: [{ organization: { id: "o1", name: "Casa Ana" }, membership: { id: "m", role: "owner" } }] });
    vi.mocked(listWhatsAppConnections).mockResolvedValue({ total: 1, connections: [{ id: "c1", user_id: "u1", organization_id: "o1", phone_number: "+5585999990000", is_active: true, connected_at: "" }] });
    vi.mocked(getOrganizationMembers).mockResolvedValue({ organization: { id: "o1", name: "x" }, total_members: 0, members: [] });
    vi.mocked(listOrganizationInvitations).mockResolvedValue({ total: 0, invitations: [] });
    render(<ConfiguracoesPage currentUser={{ ...user, id: "u1" }} organizationId="o1" dataMode="live" />);
    await screen.findByText("iPhone");
    fireEvent.click(screen.getByRole("button", { name: /Alterar Senha/ }));
    const [atual, nova, conf] = document.querySelectorAll("input[type='password']");
    fireEvent.change(atual, { target: { value: "antiga" } });
    fireEvent.change(nova, { target: { value: "nova-senha-1" } });
    fireEvent.change(conf, { target: { value: "nova-senha-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar senha" }));
    const done = await screen.findByRole("button", { name: "Pronto" });
    const phonesBefore = vi.mocked(listWhatsAppConnections).mock.calls.length;
    const membersBefore = vi.mocked(getOrganizationMembers).mock.calls.length;
    const invitesBefore = vi.mocked(listOrganizationInvitations).mock.calls.length;
    fireEvent.click(done);
    await waitFor(() => {
      expect(vi.mocked(listWhatsAppConnections).mock.calls.length).toBeGreaterThan(phonesBefore);
      expect(vi.mocked(getOrganizationMembers).mock.calls.length).toBeGreaterThan(membersBefore);
      expect(vi.mocked(listOrganizationInvitations).mock.calls.length).toBeGreaterThan(invitesBefore);
    });
  });
});
