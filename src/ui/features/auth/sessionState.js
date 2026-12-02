import { checkoutPersona } from "./checkoutIdentity.js";
import { consultantMemberships, personalOrganizations } from "./personalOrganizations.js";

export function isOnboardingRequired(session) {
  if (!session.isAuthenticated || session.isBootstrapping) return false;
  if (session.user?.onboarding_completed || checkoutPersona(session.user) === "consultant") return false;
  return true;
}

export function buildSessionAfterOnboarding({ currentSession, onboardingResult }) {
  // Mesmo filtro do bootstrap: vínculo de consultor (org de cliente) nunca entra
  // na lista do app pessoal. A org recém-criada no onboarding é do usuário.
  const personal = personalOrganizations(onboardingResult.organizations);
  const organizations = personal.length
    ? personal
    : [{ organization: onboardingResult.organization }];

  return {
    ...currentSession,
    isAuthenticated: true,
    isBootstrapping: false,
    isLoading: false,
    error: "",
    activeOrgId: onboardingResult.activeOrgId,
    organizations,
    consultantMemberships: consultantMemberships(onboardingResult.organizations),
    user: {
      ...(currentSession.user || {}),
      onboarding_completed: true,
    },
  };
}
