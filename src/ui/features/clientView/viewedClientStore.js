/**
 * Which client's account THIS TAB is showing (consultant in the client's panel, spec R2).
 *
 * `sessionStorage`, so it survives a reload, a new tab opens "Minha conta" and two tabs can show two
 * clients. Nothing here ever touches the personal keys (`fincla_active_org_id`, `fincla_last_home`).
 * With the storage unavailable the choice lives in memory (lost on reload) instead of breaking the app.
 *
 * Value: `{ organizationId, clientName, origin: "portfolio" | "report" }`.
 */
export const VIEWED_CLIENT_KEY = "fincla_viewed_client";

const text = (value) => (typeof value === "string" ? value.trim() : "");

export function normalizeViewedClient(value) {
  const organizationId = text(value?.organizationId);
  if (!organizationId) return null;
  return {
    organizationId,
    clientName: text(value.clientName),
    origin: value.origin === "report" ? "report" : "portfolio",
  };
}

export function createViewedClientStore(getStorage = () => window.sessionStorage) {
  /** `undefined` = the storage is the source of truth; anything else = it refused a write and this is the value. */
  let fallback;
  return {
    read() {
      if (fallback !== undefined) return fallback;
      try {
        return normalizeViewedClient(JSON.parse(getStorage().getItem(VIEWED_CLIENT_KEY) || "null"));
      } catch {
        return null;
      }
    },
    /** Returns what was kept (`null` when the value names no organization, which also clears). */
    write(value) {
      const next = normalizeViewedClient(value);
      if (!next) {
        this.clear();
        return null;
      }
      try {
        getStorage().setItem(VIEWED_CLIENT_KEY, JSON.stringify(next));
        fallback = undefined;
      } catch {
        fallback = next;
      }
      return next;
    },
    clear() {
      try {
        getStorage().removeItem(VIEWED_CLIENT_KEY);
        fallback = undefined;
      } catch {
        fallback = null;
      }
    },
  };
}

/** The store of this tab. */
export const viewedClientStore = createViewedClientStore();
