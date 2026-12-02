/**
 * Pure rules of the "account on screen": the chosen client's when there is one, otherwise the personal one.
 * No React, no storage, no network.
 */
export const PERSONAL_SCOPE = "personal";
export const WALLET_PATH = "/consultant/clients";
export const CONSULTANT_PROFILE_PATH = "/consultant/profile";
export const ACCESS_LOST_MESSAGE = "Este cliente não está mais na sua carteira.";

/** "Minha conta", as the app has always derived it from the session. */
export function personalAccount(session) {
  const organizationId = session?.activeOrgId ?? null;
  const entry = (session?.organizations ?? []).find((item) => item.organization.id === organizationId);
  return {
    organizationId,
    organization: entry?.organization ?? null,
    role: entry?.membership?.role ?? null,
  };
}

/** R4: only a `consultant` membership of that organization allows viewing it. */
export function hasConsultantLink(memberships, organizationId) {
  return (memberships ?? []).some(
    (item) => item?.organization?.id === organizationId && item?.membership?.role === "consultant",
  );
}

export function firstNameOf(name) {
  return String(name ?? "").trim().split(/\s+/)[0] ?? "";
}

/** R5: who may reconcile statements and invoices. */
export function canReconcile(role) {
  return role === "owner" || role === "consultant";
}

/** R7: opening any `/consultant*` route ends the client view. */
export function isConsultantPath(pathname) {
  return String(pathname ?? "").startsWith("/consultant");
}

/** Where "back to my portfolio" goes: the screen the consultant came from. */
export function returnPathFor(choice) {
  return choice?.origin === "report" && choice.organizationId
    ? `${WALLET_PATH}/${encodeURIComponent(choice.organizationId)}`
    : WALLET_PATH;
}

/**
 * THE account on screen. `choice` = the client chosen in this tab (or `null`); `load` = what is known about
 * that client (`{ organizationId, status, organization }`); `personal` = `personalAccount(session)`.
 *
 * With a client chosen, `organizationId` is the client's or `null` (still opening, failed or lost) and
 * NEVER the personal one: no screen can read or write the wrong account while the client's is on its way (R1, R9).
 */
export function resolveAccountInView({ choice, sessionReady, load, personal }) {
  if (!choice) {
    return {
      isClientView: false,
      status: "ready",
      scopeKey: PERSONAL_SCOPE,
      organizationId: personal.organizationId,
      organization: personal.organization,
      role: personal.role,
      clientOrganizationId: null,
      clientName: "",
      clientFirstName: "",
      origin: null,
    };
  }
  const current = load?.organizationId === choice.organizationId ? load : null;
  const status = sessionReady && current ? current.status : "loading";
  const organization = status === "ready" ? current.organization : null;
  const clientName = choice.clientName || organization?.name || "";
  return {
    isClientView: true,
    status,
    scopeKey: `client:${choice.organizationId}`,
    organizationId: organization ? choice.organizationId : null,
    organization,
    role: "consultant",
    clientOrganizationId: choice.organizationId,
    clientName,
    clientFirstName: firstNameOf(clientName),
    origin: choice.origin,
  };
}
