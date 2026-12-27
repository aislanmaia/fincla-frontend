// @vitest-environment jsdom
// Real apiClient + real session module + real sessionAdapter; only the network adapters are doubled.
import { renderHook, waitFor, cleanup } from "@testing-library/react";
import { AxiosError } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../pwa/push.js", () => ({ teardownPushOnLogout: vi.fn().mockResolvedValue(undefined) }));

import apiClient from "../../../../api/client";
import { sessionHttp } from "../../../../api/session";
import { useSession } from "../useSession.js";

const ok = (config, data = {}, status = 200) => ({ data, status, statusText: "", headers: {}, config });
const refuse = (config, status, data) => Promise.reject(new AxiosError("x", "ERR_BAD_REQUEST", config, null, ok(config, data, status)));
const token = `h.${btoa(JSON.stringify({ sub: "u", ent: true })).replace(/=+$/, "")}.s`;
const BLOCKED = "Esta conta está bloqueada. Fale com o suporte.";

const originalApi = apiClient.defaults.adapter;
const originalSession = sessionHttp.defaults.adapter;
let apiCalls;
let sessionCalls;
let expiredEvents;
const onExpired = () => { expiredEvents += 1; };

function arrange(refreshAnswer) {
  apiCalls = [];
  sessionCalls = [];
  expiredEvents = 0;
  localStorage.setItem("auth_token", token);
  apiClient.defaults.adapter = async (config) => {
    apiCalls.push(config.url);
    return refuse(config, 401, { detail: "Token inválido" });
  };
  sessionHttp.defaults.adapter = async (config) => {
    sessionCalls.push(config.url);
    if (config.url?.endsWith("/auth/session/refresh")) return refreshAnswer(config);
    return ok(config, {}, 204);
  };
  window.addEventListener("fincla:auth-expired", onExpired);
}

afterEach(() => {
  cleanup();
  window.removeEventListener("fincla:auth-expired", onExpired);
  localStorage.clear();
  apiClient.defaults.adapter = originalApi;
  sessionHttp.defaults.adapter = originalSession;
});

const mount = async () => {
  const hook = renderHook(() => useSession());
  await waitFor(() => expect(hook.result.current.isBootstrapping).toBe(false));
  return hook;
};

describe("opening the app with a refused badge (real client)", () => {
  it("/users/me 401 then renewal 401: the login shows the neutral notice, not an error, and never 'Token inválido'", async () => {
    arrange((config) => refuse(config, 401, { detail: "Chave inválida" }));
    const { result } = await mount();
    expect(expiredEvents).toBe(1);
    expect(result.current.notice).toBe("Sua sessão terminou. Entre novamente para continuar.");
    expect(result.current.error).toBe("");
    expect(apiCalls.every((url) => !url.includes("my-organizations"))).toBe(true);
  });

  it("/users/me 401 then renewal 403 (blocked account): the final phrase is the server's reason", async () => {
    arrange((config) => refuse(config, 403, { detail: BLOCKED }));
    const { result } = await mount();
    expect(expiredEvents).toBe(1);
    expect(result.current.error).toBe(BLOCKED);
    expect(result.current.notice).toBe("");
  });
});
