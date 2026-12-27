/** `window` event fired when the API answers 403 (the client view then checks whether it still has access). */
export const ACCESS_DENIED_EVENT = 'fincla:access-denied';

/** Detail of {@link ACCESS_DENIED_EVENT}: the machine `code` of the 403 (`detail.code`), if any, and the organization the request named. */
export interface AccessDeniedDetail {
  code: string | null;
  organizationId: string | null;
}
