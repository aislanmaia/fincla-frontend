// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { AxiosError } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../data/sessionAdapter", () => ({
  isAuthenticated: vi.fn(() => true),
  getCurrentUser: vi.fn(),
  getMyOrganizations: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPasswordWithToken: vi.fn(),
  formatSessionApiError: vi.fn((error) => String(error?.message ?? error)),
}));
vi.mock("../../../../pwa/push.js", () => ({ teardownPushOnLogout: vi.fn() }));

import { getCurrentUser, getMyOrganizations, logout } from "../../../data/sessionAdapter";
import { teardownPushOnLogout } from "../../../../pwa/push.js";
import { ConnectionErrorScreen } from "../ConnectionErrorScreen.jsx";
import { useSession } from "../useSession.js";

const USER = { id: "u", onboarding_completed: true, subscription: { status: "active", is_entitled: true } };
const httpError = (status) => new AxiosError("x", "ERR_BAD_RESPONSE", undefined, undefined, { status, data: {}, headers: {}, config: {} });
const networkError = () => new AxiosError("Network Error", "ERR_NETWORK");

beforeEach(() => {
  vi.mocked(teardownPushOnLogout).mockResolvedValue(undefined);
  vi.mocked(getMyOrganizations).mockResolvedValue({ organizations: [] });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

async function mountFailing(error) {
  vi.mocked(getCurrentUser).mockRejectedValueOnce(error);
  const hook = renderHook(() => useSession());
  await waitFor(() => expect(hook.result.current.isBootstrapping).toBe(false));
  return hook;
}

describe("useSession bootstrap — transient failures", () => {
  it.each([["network", networkError()], ["503", httpError(503)], ["429", httpError(429)]])("%s keeps token and push, shows connection error", async (_n, error) => {
    const { result } = await mountFailing(error);
    expect(result.current.connectionError).toBe(true);
    expect(result.current.isAuthenticated).toBe(false);
    expect(logout).not.toHaveBeenCalled();
    expect(teardownPushOnLogout).not.toHaveBeenCalled();
  });

  it("retry succeeds into the app", async () => {
    const { result } = await mountFailing(networkError());
    vi.mocked(getCurrentUser).mockResolvedValue(USER);
    await act(async () => { await result.current.bootstrap(); });
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.connectionError).toBe(false);
    expect(logout).not.toHaveBeenCalled();
  });

  it("the online event retries by itself", async () => {
    const { result } = await mountFailing(networkError());
    vi.mocked(getCurrentUser).mockResolvedValue(USER);
    act(() => { window.dispatchEvent(new Event("online")); });
    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
    expect(logout).not.toHaveBeenCalled();
  });

  it("online does nothing when there was no connection error", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(USER);
    const hook = renderHook(() => useSession());
    await waitFor(() => expect(hook.result.current.isAuthenticated).toBe(true));
    act(() => { window.dispatchEvent(new Event("online")); });
    expect(getCurrentUser).toHaveBeenCalledTimes(1);
  });

  it("401 ends the session as before", async () => {
    const { result } = await mountFailing(httpError(401));
    expect(result.current.connectionError).toBe(false);
    expect(teardownPushOnLogout).toHaveBeenCalledOnce();
    expect(logout).toHaveBeenCalledOnce();
  });

  it("403 ends the session as before", async () => {
    await mountFailing(httpError(403));
    expect(teardownPushOnLogout).toHaveBeenCalledOnce();
    expect(logout).toHaveBeenCalledOnce();
  });
});

describe("ConnectionErrorScreen", () => {
  it("shows the message and calls onRetry", () => {
    const onRetry = vi.fn();
    render(<ConnectionErrorScreen onRetry={onRetry} />);
    expect(screen.getByText("Não foi possível conectar ao Fincla")).toBeTruthy();
    expect(screen.getByText("Verifique sua internet e tente de novo.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
