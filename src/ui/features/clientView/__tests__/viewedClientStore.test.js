import { describe, expect, it } from "vitest";

import { VIEWED_CLIENT_KEY, createViewedClientStore } from "../viewedClientStore.js";

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => void map.set(key, String(value)),
    removeItem: (key) => void map.delete(key),
  };
}
const camila = { organizationId: "org-camila", clientName: "Camila Duarte", origin: "report" };
const bruno = { organizationId: "org-bruno", clientName: "Bruno Lima", origin: "portfolio" };

describe("viewedClientStore", () => {
  it("writes, reads and clears one key of the tab's storage", () => {
    const storage = memoryStorage();
    const store = createViewedClientStore(() => storage);
    expect(store.read()).toBeNull();
    expect(store.write(camila)).toEqual(camila);
    expect([...storage.map.keys()]).toEqual([VIEWED_CLIENT_KEY]);
    // Another instance over the same storage is a reload of the tab.
    expect(createViewedClientStore(() => storage).read()).toEqual(camila);
    store.clear();
    expect(store.read()).toBeNull();
    expect(storage.map.size).toBe(0);
  });

  it("R2: two tabs (two storages) keep two clients", () => {
    const [first, second] = [memoryStorage(), memoryStorage()];
    const tabA = createViewedClientStore(() => first);
    const tabB = createViewedClientStore(() => second);
    tabA.write(camila);
    tabB.write(bruno);
    expect(tabA.read().organizationId).toBe("org-camila");
    expect(tabB.read().organizationId).toBe("org-bruno");
    tabA.clear();
    expect(tabB.read().organizationId).toBe("org-bruno");
  });

  it("only an organization makes a choice; origin defaults to the portfolio and the name may be missing", () => {
    const storage = memoryStorage();
    const store = createViewedClientStore(() => storage);
    expect(store.write({ organizationId: "x", origin: "elsewhere" })).toEqual({ organizationId: "x", clientName: "", origin: "portfolio" });
    expect(store.write({ clientName: "Sem organização" })).toBeNull();
    expect(storage.map.size).toBe(0);
    for (const raw of ["{broken", "null", "7", '"org"', '{"organizationId":""}', '{"organizationId":12}']) {
      expect(createViewedClientStore(() => memoryStorage({ [VIEWED_CLIENT_KEY]: raw })).read(), raw).toBeNull();
    }
  });

  it("a storage that cannot even be reached does not break: the choice lives in memory", () => {
    const store = createViewedClientStore(() => { throw new Error("SecurityError"); });
    expect(store.read()).toBeNull();
    expect(() => store.write(camila)).not.toThrow();
    expect(store.read()).toEqual(camila);
    expect(() => store.clear()).not.toThrow();
    expect(store.read()).toBeNull();
  });

  it("a storage that reads but refuses to write or remove still answers with the last choice", () => {
    const storage = memoryStorage({ [VIEWED_CLIENT_KEY]: JSON.stringify(camila) });
    const refusing = { ...storage, setItem: () => { throw new Error("QuotaExceededError"); }, removeItem: () => { throw new Error("nope"); } };
    const store = createViewedClientStore(() => refusing);
    store.write(bruno);
    expect(store.read()).toEqual(bruno);
    store.clear();
    expect(store.read()).toBeNull();
  });
});
