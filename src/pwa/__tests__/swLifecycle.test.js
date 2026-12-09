import { describe, expect, it, vi } from "vitest";

import { watchRegistration } from "../swLifecycle.js";
import { createUpdateStore } from "../updateStore.js";

class Fake extends EventTarget {}
function worker(state = "installing") {
  const w = new Fake();
  w.state = state;
  w.postMessage = vi.fn();
  w.setState = (s) => { w.state = s; w.dispatchEvent(new Event("statechange")); };
  return w;
}
function setup({ controller = null, active = null, waiting = null, installing = null } = {}) {
  const container = Object.assign(new Fake(), { controller });
  const registration = Object.assign(new Fake(), { active, waiting, installing });
  const store = createUpdateStore();
  const reload = vi.fn();
  watchRegistration({ container, registration, store, reload });
  return { container, registration, store, reload };
}
const foundNewVersion = (registration, w = worker()) => {
  registration.installing = w;
  registration.dispatchEvent(new Event("updatefound"));
  registration.installing = null;
  registration.waiting = w;
  w.setState("installed");
  return w;
};

describe("service worker lifecycle", () => {
  it("page without controller, update found later: prompt, tap, reload exactly once", () => {
    const { container, registration, store, reload } = setup({ controller: null, active: worker("activated") });
    const w = foundNewVersion(registration);
    expect(store.getSnapshot()).toBeGreaterThan(0);
    store.apply();
    expect(w.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
    container.dispatchEvent(new Event("controllerchange"));
    container.dispatchEvent(new Event("controllerchange"));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("controlled page: prompt, tap, reload exactly once", () => {
    const { container, registration, store, reload } = setup({ controller: worker("activated"), active: worker("activated") });
    const w = foundNewVersion(registration);
    expect(store.getSnapshot()).toBeGreaterThan(0);
    expect(reload).not.toHaveBeenCalled();
    store.apply();
    expect(w.postMessage).toHaveBeenCalledTimes(1);
    container.dispatchEvent(new Event("controllerchange"));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("first install: no prompt and no reload when clientsClaim fires controllerchange", () => {
    const { container, registration, store, reload } = setup();
    const w = worker();
    registration.installing = w;
    registration.dispatchEvent(new Event("updatefound"));
    w.setState("installed");
    w.setState("activated");
    container.controller = w;
    container.dispatchEvent(new Event("controllerchange"));
    expect(store.getSnapshot()).toBe(0);
    expect(reload).not.toHaveBeenCalled();
  });

  it("a worker already waiting at load shows the prompt", () => {
    const { store } = setup({ controller: worker("activated"), waiting: worker("installed") });
    expect(store.getSnapshot()).toBeGreaterThan(0);
  });

  it("does not reload on controllerchange the user did not ask for", () => {
    const { container, registration, reload } = setup({ controller: worker("activated"), active: worker("activated") });
    foundNewVersion(registration);
    container.dispatchEvent(new Event("controllerchange"));
    expect(reload).not.toHaveBeenCalled();
  });

  it("repeated statechange/updatefound for the same worker announces once", () => {
    const { registration, store } = setup({ controller: worker("activated"), active: worker("activated") });
    const w = foundNewVersion(registration);
    const v = store.getSnapshot();
    registration.dispatchEvent(new Event("updatefound"));
    w.setState("installed");
    expect(store.getSnapshot()).toBe(v);
  });

  it("a different later worker bumps the version (prompt can reappear)", () => {
    const { registration, store } = setup({ controller: worker("activated"), active: worker("activated") });
    foundNewVersion(registration);
    const v = store.getSnapshot();
    foundNewVersion(registration);
    expect(store.getSnapshot()).toBe(v + 1);
  });
});
