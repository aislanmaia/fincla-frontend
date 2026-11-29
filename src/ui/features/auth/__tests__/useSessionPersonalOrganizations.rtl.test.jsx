// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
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

import { getCurrentUser, getMyOrganizations } from "../../../data/sessionAdapter";
import { useSession } from "../useSession.js";

const ACTIVE_ORG_KEY = "fincla_active_org_id";
const CLIENT = "11111111-1111-4111-8111-111111111111";
const OWN = "22222222-2222-4222-8222-222222222222";
const entry = (id, role) => ({ organization: { id, name: id }, membership: { id: `m-${id}`, role } });

const consultant = {
  id: "consultor",
  is_consultant: true,
  onboarding_completed: true,
  subscription: { plan: "consultant_pro", status: "active", is_entitled: true, features: ["multi_org_dashboard"] },
};

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(getCurrentUser).mockResolvedValue(consultant);
});

afterEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});

/**
 * O bug de produção (2026-11-28): o consultor sem conta pessoal tinha como única
 * organização a do cliente que assessora (`membership.role = "consultant"`), e a
 * sessão a escolhia como ativa — "Minha conta" abria o painel do CLIENTE.
 */
describe("useSession — vínculo de consultor nunca vira 'Minha conta'", () => {
  it("consultor só com cliente: sessão sem organizações e sem org ativa", async () => {
    vi.mocked(getMyOrganizations).mockResolvedValue({ organizations: [entry(CLIENT, "consultant")] });

    const { result } = renderHook(() => useSession());
    await waitFor(() => expect(result.current.isBootstrapping).toBe(false));

    expect(result.current.organizations).toEqual([]);
    expect(result.current.activeOrgId).toBeNull();
    expect(window.localStorage.getItem(ACTIVE_ORG_KEY)).toBeNull();
  });

  it("org do cliente guardada no navegador não é reaproveitada; cai na org própria", async () => {
    window.localStorage.setItem(ACTIVE_ORG_KEY, CLIENT);
    vi.mocked(getMyOrganizations).mockResolvedValue({
      organizations: [entry(CLIENT, "consultant"), entry(OWN, "owner")],
    });

    const { result } = renderHook(() => useSession());
    await waitFor(() => expect(result.current.isBootstrapping).toBe(false));

    expect(result.current.organizations.map((item) => item.organization.id)).toEqual([OWN]);
    expect(result.current.activeOrgId).toBe(OWN);
    expect(window.localStorage.getItem(ACTIVE_ORG_KEY)).toBe(OWN);
  });

  // Revisão do #384: o refresh tratava `is_entitled` ausente como "travado" e
  // zerava as orgs — sem orgs, o consultor COM conta pessoal seria tirado dela.
  it("refreshAccess com `is_entitled` ausente mantém a conta pessoal (mesma regra do bootstrap)", async () => {
    const legacyBackendUser = { ...consultant, subscription: { plan: "consultant_pro", status: "active", features: ["multi_org_dashboard"] } };
    vi.mocked(getCurrentUser).mockResolvedValue(legacyBackendUser);
    vi.mocked(getMyOrganizations).mockResolvedValue({ organizations: [entry(OWN, "owner")] });
    const { result } = renderHook(() => useSession());
    await waitFor(() => expect(result.current.activeOrgId).toBe(OWN));

    await act(async () => {
      await result.current.refreshAccess();
    });

    expect(result.current.activeOrgId).toBe(OWN);
    expect(result.current.organizations.map((item) => item.organization.id)).toEqual([OWN]);
  });

  it("refreshAccess aplica o mesmo filtro", async () => {
    vi.mocked(getMyOrganizations).mockResolvedValue({ organizations: [entry(OWN, "owner")] });
    const { result } = renderHook(() => useSession());
    await waitFor(() => expect(result.current.activeOrgId).toBe(OWN));

    vi.mocked(getMyOrganizations).mockResolvedValue({ organizations: [entry(CLIENT, "consultant")] });
    await result.current.refreshAccess();

    await waitFor(() => expect(result.current.activeOrgId).toBeNull());
    expect(result.current.organizations).toEqual([]);
  });
});
