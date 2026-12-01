import { createContext, useContext } from "react";

/**
 * Internal API of the client view (consultant inside a client's panel).
 *
 * `const view = useClientView()` anywhere under `App` (personal app, boot shell and `/consultant`):
 *
 * - `enterClient({ organizationId, clientName, origin })`: `origin` is `"portfolio"` (default) or `"report"`.
 *   Chooses the client in THIS tab and opens `/dashboard`.
 * - `leaveClient()`: opens the screen the consultant came from (portfolio or that client's report); arriving
 *   there clears the choice. Without a client it does nothing.
 * - `isClientView`: a client is chosen (in any `status`).
 * - `status`: `"ready"` | `"loading"` | `"error"` | `"lost"`. Personal account is always `"ready"`.
 *   Outside `"ready"` there is no `organizationId`, no page is drawn (except the dashboard skeleton while
 *   loading) and nothing can be saved.
 * - `organizationId`, `organization`, `role`: the account on screen (`role` is `"consultant"` in a client's).
 * - `clientOrganizationId`: the chosen client, known from the first frame.
 * - `clientName`, `clientFirstName`: from `enterClient`; organization name when there is none.
 * - `origin`: where the consultant came from.
 * - `retry()`: opens the client again after `"error"`.
 * - `notice`: `null` or `{ type: "access-lost", organizationId, clientName }` (text: `ACCESS_LOST_MESSAGE` in
 *   `viewedAccount.js`), left for the portfolio screen; `dismissNotice()` removes it.
 */
const noop = () => {};

const OUTSIDE = Object.freeze({
  isClientView: false,
  status: "ready",
  scopeKey: "personal",
  organizationId: null,
  organization: null,
  role: null,
  clientOrganizationId: null,
  clientName: "",
  clientFirstName: "",
  origin: null,
  notice: null,
  dismissNotice: noop,
  enterClient: noop,
  leaveClient: noop,
  retry: noop,
});

export const ClientViewContext = createContext(OUTSIDE);

export function useClientView() {
  return useContext(ClientViewContext);
}
