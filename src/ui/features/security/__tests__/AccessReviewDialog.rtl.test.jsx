// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../api/organizations", () => ({
  getMyOrganizations: vi.fn(),
  getOrganizationMembers: vi.fn(),
  removeMember: vi.fn(),
  listOrganizationInvitations: vi.fn(),
  cancelOrganizationInvitation: vi.fn(),
}));
vi.mock("../../../../api/whatsappConnections", () => ({
  listWhatsAppConnections: vi.fn(),
  unlinkWhatsAppPhone: vi.fn(),
}));

import {
  cancelOrganizationInvitation,
  getMyOrganizations,
  getOrganizationMembers,
  listOrganizationInvitations,
  removeMember,
} from "../../../../api/organizations";
import { listWhatsAppConnections, unlinkWhatsAppPhone } from "../../../../api/whatsappConnections";
import { AccessReviewDialog } from "../AccessReviewDialog.jsx";

const me = { id: "u-me", email: "ana@x.com", first_name: "Ana" };
const org = (id, name, role) => ({ organization: { id, name }, membership: { id: `m-${id}`, role } });

function seed({ orgs, members = {}, invites = {}, phones = {} }) {
  vi.mocked(getMyOrganizations).mockResolvedValue({ total: orgs.length, organizations: orgs });
  vi.mocked(getOrganizationMembers).mockImplementation(async (id) => ({ organization: { id, name: id }, total_members: 0, members: members[id] ?? [] }));
  vi.mocked(listOrganizationInvitations).mockImplementation(async (id) => ({ total: 0, invitations: invites[id] ?? [] }));
  vi.mocked(listWhatsAppConnections).mockImplementation(async (id) => ({ total: 0, connections: phones[id] ?? [] }));
}
const phone = (id, user_id, n, is_active = true) => ({ id, user_id, organization_id: "o1", phone_number: n, is_active, connected_at: "2026-01-01T00:00:00Z" });
const member = (user_id, role = "member") => ({ membership_id: `ms-${user_id}`, user_id, role, created_at: "2026-01-01T00:00:00Z" });
const invite = (id, email, status = "pending") => ({ id, email, organization_id: "o1", status, expires_at: "", created_at: "", accepted_at: null, cancelled_at: null, last_sent_at: null });

beforeEach(() => {
  vi.mocked(unlinkWhatsAppPhone).mockResolvedValue(undefined);
  vi.mocked(removeMember).mockResolvedValue(undefined);
  vi.mocked(cancelOrganizationInvitation).mockResolvedValue(undefined);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("AccessReviewDialog", () => {
  it("lists phones, members and pending invites per account the person owns", async () => {
    seed({
      orgs: [org("o1", "Casa Ana", "owner")],
      members: { o1: [member("u-me", "owner"), member("u-spouse")] },
      invites: { o1: [invite("i1", "novo@x.com"), invite("i2", "velho@x.com", "accepted")] },
      phones: { o1: [phone("c1", "u-me", "+5585999990000"), phone("c2", "u-x", "+5511888880000", false)] },
    });
    render(<AccessReviewDialog user={me} onClose={vi.fn()} />);
    expect(await screen.findByText(/Sua senha foi trocada\. Confira quem ainda tem acesso à sua conta\./)).toBeTruthy();
    expect(screen.getByText("Casa Ana")).toBeTruthy();
    expect(screen.getByText("+5585999990000")).toBeTruthy();
    expect(screen.queryByText("+5511888880000")).toBeNull();
    expect(screen.getByText(/Participante \(u-spouse/)).toBeTruthy();
    expect(screen.getByText("novo@x.com")).toBeTruthy();
    expect(screen.queryByText("velho@x.com")).toBeNull();
  });

  it("removes a phone only after confirmation, and keeps it visible as removed", async () => {
    seed({ orgs: [org("o1", "Casa Ana", "owner")], phones: { o1: [phone("c1", "u-me", "+5585999990000")] } });
    render(<AccessReviewDialog user={me} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: /Remover.*\+5585999990000/ }));
    expect(unlinkWhatsAppPhone).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar remoção" }));
    await waitFor(() => expect(unlinkWhatsAppPhone).toHaveBeenCalledWith("c1"));
    expect(await screen.findByText("Removido")).toBeTruthy();
    expect(screen.getByText("+5585999990000")).toBeTruthy();
  });

  it("cancelling the confirmation does not call the API", async () => {
    seed({ orgs: [org("o1", "Casa Ana", "owner")], phones: { o1: [phone("c1", "u-me", "+5585999990000")] } });
    render(<AccessReviewDialog user={me} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: /Remover.*\+5585999990000/ }));
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(unlinkWhatsAppPhone).not.toHaveBeenCalled();
    expect(screen.queryByText("Removido")).toBeNull();
  });

  it("removes a member and cancels an invite through the right routes", async () => {
    seed({
      orgs: [org("o1", "Casa Ana", "owner")],
      members: { o1: [member("u-spouse")] },
      invites: { o1: [invite("i1", "novo@x.com")] },
    });
    render(<AccessReviewDialog user={me} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: /Remover.*u-spouse/ }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar remoção" }));
    await waitFor(() => expect(removeMember).toHaveBeenCalledWith("o1", "u-spouse"));

    fireEvent.click(await screen.findByRole("button", { name: /Cancelar convite.*novo@x.com/ }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar remoção" }));
    await waitFor(() => expect(cancelOrganizationInvitation).toHaveBeenCalledWith("o1", "i1"));
    expect((await screen.findAllByText("Removido")).length).toBe(2);
  });

  it("renders nothing and closes itself when there is nothing to review", async () => {
    seed({ orgs: [org("o1", "Casa Ana", "owner")], members: { o1: [member("u-me", "owner")] } });
    const onClose = vi.fn();
    const { container } = render(<AccessReviewDialog user={me} onClose={onClose} />);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(container.textContent).toBe("");
  });

  it("a person who is not the owner of any account sees nothing: the review does not appear and nothing is listed", async () => {
    seed({
      orgs: [org("o2", "Casa do Beto", "member")],
      members: { o2: [member("u-beto", "owner"), member("u-me")] },
      invites: { o2: [invite("i9", "outro@x.com")] },
      phones: { o2: [phone("c1", "u-me", "+5585999990000"), phone("c9", "u-beto", "+5511777770000")] },
    });
    const onClose = vi.fn();
    render(<AccessReviewDialog user={me} onClose={onClose} />);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText("+5585999990000")).toBeNull();
    expect(getOrganizationMembers).not.toHaveBeenCalled();
    expect(listOrganizationInvitations).not.toHaveBeenCalled();
    expect(listWhatsAppConnections).not.toHaveBeenCalled();
  });

  it("lists only the accounts the person owns when they also belong to someone else's", async () => {
    seed({
      orgs: [org("o1", "Casa Ana", "owner"), org("o2", "Casa do Beto", "member")],
      phones: { o1: [phone("c1", "u-me", "+5585999990000")], o2: [phone("c9", "u-me", "+5511777770000")] },
    });
    render(<AccessReviewDialog user={me} onClose={vi.fn()} />);
    expect(await screen.findByText("+5585999990000")).toBeTruthy();
    expect(screen.queryByText("+5511777770000")).toBeNull();
    expect(screen.queryByText("Casa do Beto")).toBeNull();
  });

  it("never offers to remove the person themselves or another owner of the account", async () => {
    seed({
      orgs: [org("o1", "Casa Ana", "owner")],
      members: { o1: [
        { ...member("u-me"), first_name: "Ana", email: "ana@x.com" },
        { ...member("u-other-owner", "owner"), first_name: "Otávio", last_name: "Dono", email: "otavio@x.com" },
        { ...member("u-spouse"), first_name: "Beto", email: "beto@x.com" },
      ] },
    });
    render(<AccessReviewDialog user={me} onClose={vi.fn()} />);
    expect(await screen.findByText("Beto")).toBeTruthy();
    expect(screen.queryByText("Otávio Dono")).toBeNull();
    expect(screen.queryByText("otavio@x.com")).toBeNull();
    expect(screen.queryByText("ana@x.com")).toBeNull();
    expect(screen.getAllByRole("button", { name: /^Remover / }).length).toBe(1);
  });

  it("on a network failure while removing, warns and does NOT mark the item as removed", async () => {
    seed({ orgs: [org("o1", "Casa Ana", "owner")], phones: { o1: [phone("c1", "u-me", "+5585999990000")] } });
    vi.mocked(unlinkWhatsAppPhone).mockRejectedValueOnce(new Error("Network Error"));
    render(<AccessReviewDialog user={me} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: /Remover.*\+5585999990000/ }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar remoção" }));
    expect(await screen.findByText(/Não foi possível remover agora/)).toBeTruthy();
    expect(screen.queryByText("Removido")).toBeNull();
    // and the person can try again
    fireEvent.click(screen.getByRole("button", { name: "Confirmar remoção" }));
    expect(await screen.findByText("Removido")).toBeTruthy();
  });

  it("two quick clicks on Confirmar remoção send a single request", async () => {
    seed({ orgs: [org("o1", "Casa Ana", "owner")], phones: { o1: [phone("c1", "u-me", "+5585999990000")] } });
    let finish;
    vi.mocked(unlinkWhatsAppPhone).mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    render(<AccessReviewDialog user={me} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: /Remover.*\+5585999990000/ }));
    const confirm = screen.getByRole("button", { name: "Confirmar remoção" });
    // both clicks reach the handler before React re-renders the disabled button
    act(() => { confirm.click(); confirm.click(); });
    expect(unlinkWhatsAppPhone).toHaveBeenCalledTimes(1);
    await act(async () => { finish(); });
    expect(await screen.findByText("Removido")).toBeTruthy();
  });
  it("ignores client accounts of a consultant", async () => {
    seed({ orgs: [org("o3", "Cliente", "consultant")], phones: { o3: [phone("c1", "u-me", "+5585999990000")] } });
    const onClose = vi.fn();
    render(<AccessReviewDialog user={me} onClose={onClose} />);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(listWhatsAppConnections).not.toHaveBeenCalled();
  });

  it("warns on a listing failure and retries", async () => {
    seed({ orgs: [org("o1", "Casa Ana", "owner")], phones: { o1: [phone("c1", "u-me", "+5585999990000")] } });
    vi.mocked(listWhatsAppConnections).mockRejectedValueOnce(new Error("Network Error"));
    render(<AccessReviewDialog user={me} onClose={vi.fn()} />);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText(/A troca de senha continua valendo/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("+5585999990000")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("Pronto closes", async () => {
    seed({ orgs: [org("o1", "Casa Ana", "owner")], phones: { o1: [phone("c1", "u-me", "+5585999990000")] } });
    const onClose = vi.fn();
    render(<AccessReviewDialog user={me} onClose={onClose} />);
    fireEvent.click(await screen.findByRole("button", { name: "Pronto" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("shows a member by full name with the e-mail below, only the e-mail without a name, and the old text with neither", async () => {
    seed({
      orgs: [org("o1", "Casa Ana", "owner")],
      members: { o1: [
        { ...member("u-a"), first_name: "Beto", last_name: "Souza", email: "beto@x.com" },
        { ...member("u-b"), first_name: null, last_name: null, email: "so-email@x.com" },
        { ...member("u-c"), first_name: null, last_name: null, email: null },
      ] },
    });
    render(<AccessReviewDialog user={me} onClose={vi.fn()} />);
    expect(await screen.findByText("Beto Souza")).toBeTruthy();
    expect(screen.getByText("beto@x.com")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remover Beto Souza" })).toBeTruthy();
    expect(screen.getByText("so-email@x.com")).toBeTruthy();
    expect(screen.getAllByText("so-email@x.com").length).toBe(1);
    expect(screen.getByText(/Participante \(u-c/)).toBeTruthy();
    expect(screen.queryByText(/Participante \(u-a/)).toBeNull();
    expect(screen.queryByText(/Participante \(u-b/)).toBeNull();
  });
});
