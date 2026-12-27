import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { getOrganization } from "../../../api/organizations";
import { ACCESS_DENIED_EVENT } from "../../../api/accessEvents";
import { firstPathSegment } from "../../routing/appSegments.js";
import { clearDashboardMemory } from "../dashboard/dashboardCache.js";
import { forgetShape } from "../dashboard/dashboardShape.js";
import { clearNovaTransacaoSummaryCache } from "../novaTransacao/useNovaTransacaoPeriodSaldo.js";
import {
  CONSULTANT_PROFILE_PATH,
  WALLET_PATH,
  hasConsultantLink,
  isConsultantPath,
  personalAccount,
  resolveAccountInView,
  returnPathFor,
} from "./viewedAccount.js";

const IDLE = { organizationId: null, status: "idle", organization: null };

/**
 * The client view of this tab. Called ONCE, in `App`, which hands the result to every screen and publishes
 * it in `ClientViewContext` (read it with `useClientView()`; the shape is documented there).
 *
 * The choice itself lives in the session (`session.viewedClient`, `useSession`), which clears it on logout,
 * expired session and locked subscription. Here: opening the client (R4, R9), leaving (R7), losing access
 * and dropping what was cached (R8).
 */
export function useClientViewState({ session, pathname, navigate }) {
  const choice = session.viewedClient ?? null;
  const organizationId = choice?.organizationId ?? null;
  const sessionReady = Boolean(session.isAuthenticated) && !session.isBootstrapping;
  const memberships = session.consultantMemberships;

  const [load, setLoad] = useState(IDLE);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState(null);

  // Read by callbacks and delayed responses: always the latest render's.
  const latest = useRef(null);
  latest.current = { session, choice, navigate };

  const loseAccess = useCallback((id) => {
    const { choice: current, navigate: go } = latest.current;
    if (current?.organizationId !== id) return;
    setLoad({ organizationId: id, status: "lost", organization: null });
    setNotice({ type: "access-lost", organizationId: id, clientName: current.clientName });
    // The choice is cleared on arrival (R7 below): clearing it here would draw the personal account for a frame.
    go({ to: WALLET_PATH, search: {}, replace: true });
  }, []);

  /** Asks the server for the memberships again; leaves (with the notice) only if the link is really gone. */
  const checking = useRef(new Map());
  const verifyAccess = useCallback((id) => {
    const pending = checking.current.get(id);
    if (pending) return pending;
    const check = Promise.resolve()
      .then(() => latest.current.session.refreshMemberships())
      .then((fresh) => {
        // `null`: the session changed under the question (sign-out, another person); nothing is known.
        if (fresh === null || hasConsultantLink(fresh, id)) return true;
        loseAccess(id);
        return false;
      })
      // Could not ask: nothing is known, so nothing changes.
      .catch(() => true)
      .finally(() => checking.current.delete(id));
    checking.current.set(id, check);
    return check;
  }, [loseAccess]);

  // Open the client: the link first (R4), then the organization.
  useEffect(() => {
    if (!sessionReady || !organizationId) {
      setLoad(IDLE);
      return undefined;
    }
    let cancelled = false;
    setLoad({ organizationId, status: "loading", organization: null });
    // Access lost while this was in flight (a 403) stays lost.
    const settle = (nextStatus, found = null) =>
      setLoad((state) => (state.status === "lost" && state.organizationId === organizationId ? state : { organizationId, status: nextStatus, organization: found }));
    (async () => {
      try {
        const { session: current } = latest.current;
        // A client added a moment ago is not in the session's list yet: ask the server before refusing.
        if (!hasConsultantLink(current.consultantMemberships, organizationId)) {
          const fresh = await current.refreshMemberships();
          if (cancelled || fresh === null) return;
          if (!hasConsultantLink(fresh, organizationId)) {
            loseAccess(organizationId);
            return;
          }
        }
        const organization = await getOrganization(organizationId);
        if (cancelled) return;
        // Never put on screen an organization other than the one asked for.
        if (organization?.id !== organizationId) throw new Error("unexpected organization");
        settle("ready", organization);
      } catch (error) {
        if (cancelled) return;
        if (error?.response?.status === 403 && !(await verifyAccess(organizationId))) return;
        if (!cancelled) settle("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionReady, organizationId, attempt, loseAccess, verifyAccess]);

  // R4 during use: a refreshed membership list without the link, or the server refusing a request.
  const linked = organizationId ? hasConsultantLink(memberships, organizationId) : false;
  const opened = load.status === "ready" && load.organizationId === organizationId;
  useEffect(() => {
    if (sessionReady && opened && !linked) void verifyAccess(organizationId);
  }, [sessionReady, opened, linked, organizationId, verifyAccess]);
  useEffect(() => {
    if (!sessionReady || !organizationId) return undefined;
    const onDenied = () => void verifyAccess(organizationId);
    window.addEventListener(ACCESS_DENIED_EVENT, onDenied);
    return () => window.removeEventListener(ACCESS_DENIED_EVENT, onDenied);
  }, [sessionReady, organizationId, verifyAccess]);

  // R7: arriving on a consultant route ends the view. On `pathname` only: `enterClient` runs ON such a route.
  useEffect(() => {
    if (isConsultantPath(pathname) && latest.current.choice) latest.current.session.setViewedClient(null);
  }, [pathname]);
  // The client's profile is not the consultant's to see: leave and open the consultant's own.
  useEffect(() => {
    if (sessionReady && organizationId && firstPathSegment(pathname) === "profile") {
      latest.current.navigate({ to: CONSULTANT_PROFILE_PATH, search: {}, replace: true });
    }
  }, [sessionReady, organizationId, pathname]);

  // R8: leaving (or switching) drops what was cached about the previous client.
  const previous = useRef(organizationId);
  useEffect(() => {
    const before = previous.current;
    if (before === organizationId) return;
    previous.current = organizationId;
    clearDashboardMemory();
    clearNovaTransacaoSummaryCache();
    if (before) forgetShape(before);
  }, [organizationId]);

  const signedOut = !session.isAuthenticated && !session.isBootstrapping;
  useEffect(() => {
    if (signedOut) setNotice(null);
  }, [signedOut]);

  const enterClient = useCallback((client) => {
    if (!client?.organizationId) return;
    // Committed before navigating: the destination must never render without the choice.
    flushSync(() => {
      setNotice(null);
      latest.current.session.setViewedClient(client);
    });
    latest.current.navigate({ to: "/dashboard", search: {} });
  }, []);

  const leaveClient = useCallback(() => {
    const { choice: current, navigate: go } = latest.current;
    if (current) go({ to: returnPathFor(current), search: {} });
  }, []);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const dismissNotice = useCallback(() => setNotice(null), []);

  const account = resolveAccountInView({ choice, sessionReady, load, personal: personalAccount(session) });
  const { isClientView, status, scopeKey, role, organization, clientOrganizationId, clientName, clientFirstName, origin } = account;
  const viewedId = account.organizationId;

  return useMemo(
    () => ({
      isClientView, status, scopeKey, organizationId: viewedId, organization, role,
      clientOrganizationId, clientName, clientFirstName, origin,
      notice, dismissNotice, enterClient, leaveClient, retry,
    }),
    [isClientView, status, scopeKey, viewedId, organization, role, clientOrganizationId, clientName, clientFirstName, origin, notice, dismissNotice, enterClient, leaveClient, retry],
  );
}
