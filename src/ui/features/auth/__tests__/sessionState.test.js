import { describe, expect, it } from "vitest";
import {
  buildSessionAfterOnboarding,
  isOnboardingRequired,
} from "../sessionState.js";

describe("sessionState", () => {
  it("não exige onboarding quando o usuário já foi marcado como concluído", () => {
    expect(isOnboardingRequired({
      isAuthenticated: true,
      isBootstrapping: false,
      organizations: [],
      user: { onboarding_completed: true },
    })).toBe(false);
  });

  it("exige onboarding quando a flag está false mesmo com organização existente", () => {
    expect(isOnboardingRequired({
      isAuthenticated: true,
      isBootstrapping: false,
      organizations: [
        {
          organization: { id: "org-1", name: "Casa", org_type: "couple" },
        },
      ],
      user: { onboarding_completed: false },
    })).toBe(true);
  });

  it("usa a organização criada como fallback ao concluir onboarding", () => {
    expect(buildSessionAfterOnboarding({
      currentSession: {
        isAuthenticated: true,
        isBootstrapping: false,
        isLoading: false,
        error: "",
        activeOrgId: null,
        organizations: [],
        user: { id: "u1", onboarding_completed: false },
      },
      onboardingResult: {
        activeOrgId: "org-1",
        organization: { id: "org-1", name: "Nova Org", org_type: "couple" },
        organizations: [],
      },
    })).toMatchObject({
      activeOrgId: "org-1",
      organizations: [
        {
          organization: { id: "org-1", name: "Nova Org", org_type: "couple" },
        },
      ],
      user: { onboarding_completed: true },
    });
  });
  // Revisão do #384: o onboarding devolve a lista crua de `/my-organizations`, que
  // inclui as orgs de cliente (`role: consultant`). Elas não entram no app pessoal.
  it("descarta os vínculos de consultor ao concluir onboarding", () => {
    const own = { organization: { id: "org-1", name: "Minha" }, membership: { id: "m1", role: "owner" } };
    const client = { organization: { id: "cli", name: "Cliente" }, membership: { id: "m2", role: "consultant" } };
    const next = buildSessionAfterOnboarding({
      currentSession: { isAuthenticated: true, organizations: [], user: { id: "u1" } },
      onboardingResult: { activeOrgId: "org-1", organization: own.organization, organizations: [client, own] },
    });
    expect(next.organizations).toEqual([own]);
  });
});
