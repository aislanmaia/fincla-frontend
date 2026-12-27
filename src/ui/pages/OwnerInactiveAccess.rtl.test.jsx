// @vitest-environment jsdom
import { cleanup, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PERSONAL, createFakeServer, openApp, setWidth } from "../features/clientView/__tests__/appClientViewHarness.jsx";
import { viewedClientStore } from "../features/clientView/viewedClientStore.js";
import { overviewEmpty } from "../../test/fakeOverviewApi.js";
import { orgDayBehindDevice } from "../features/cardHub/__tests__/orgTodayMock.js";
vi.mock("../time/useOrganizationToday.js", async () => (await import("../features/cardHub/__tests__/orgTodayMock.js")).orgTodayModule());

const OWN = "00000000-0000-4000-8000-0000000000a1";
let server;

const memberUser = (extra = {}) => ({
  id: "member-user",
  first_name: "Maria",
  last_name: "Membro",
  email: "maria@example.com",
  onboarding_completed: true,
  subscription: { plan: "essential", status: "expired", gateway_provider: "member", is_entitled: false, access_reason: "owner_inactive", features: [], ...extra },
});

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  viewedClientStore.clear();
  setWidth(1280);
  server = createFakeServer();
  server.memberships = [[PERSONAL, "member"]];
  server.user = memberUser();
});
afterEach(cleanup);

describe("member whose account owner lost access", () => {
  it("opens the pause page and never the payment screen", async () => {
    const app = await openApp("/dashboard");
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Seu acesso está pausado");
    expect(screen.getByText(/depende da assinatura de quem é dono dela/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /pag|assin|checkout/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /pag|assin|checkout|plano/i })).toBeNull();
    expect(app.path()).not.toMatch(/checkout|access/);
    expect(server.requests.some((r) => r.url.includes("checkout"))).toBe(false);
  });

  it("stays on the page when the member lands on /checkout or /access", async () => {
    for (const path of ["/checkout", "/access"]) {
      cleanup();
      await openApp(path);
      expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Seu acesso está pausado");
    }
  });

  it("'Verificar acesso' asks the server again and opens the app once the owner is back", async () => {
    await openApp("/dashboard");
    await screen.findByText(/Seu acesso está/);
    const before = server.requests.filter((r) => r.url === "/users/me").length;
    server.user = memberUser({ status: "active", is_entitled: true, access_reason: "subscription" });
    await userEvent.click(screen.getByRole("button", { name: "Verificar acesso" }));
    await waitFor(() => expect(server.requests.filter((r) => r.url === "/users/me").length).toBeGreaterThan(before));
    await waitFor(() => expect(screen.queryByText(/Seu acesso está/)).toBeNull());
    expect(server.requests.some((r) => r.url === "/overview")).toBe(true);
  });

  it("'Sair da conta' is offered", async () => {
    await openApp("/dashboard");
    expect(await screen.findByRole("button", { name: "Sair da conta" })).toBeInTheDocument();
  });
});

describe("member with an account of their own, in an account whose owner lost access", () => {
  const OWN_ORG = "22222222-2222-4222-8222-222222222222";
  const denied = (detail) => (request) => (request.params?.organization_id === PERSONAL ? { status: 403, data: { detail } } : undefined);

  beforeEach(() => {
    server.user = { ...memberUser(), subscription: { plan: "pro", status: "active", gateway_provider: "asaas", is_entitled: true, access_reason: "subscription", features: [] } };
    server.memberships = [[PERSONAL, "member"], [OWN_ORG, "owner"]];
    window.localStorage.setItem("fincla_active_org_id", PERSONAL);
  });

  it("shows the explanation in place of the content and switches to the own account", async () => {
    server.override = denied({ code: "owner_inactive", message: "O acesso a esta conta depende da assinatura do dono, que não está ativa." });
    await openApp("/dashboard");
    expect(await screen.findByText(/depende da assinatura de quem é dono dela/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /pag|assin|checkout/i })).toBeNull();
    server.override = null;
    await userEvent.click(screen.getByRole("button", { name: "Ir para minha conta" }));
    await waitFor(() => expect(screen.queryByText(/depende da assinatura de quem é dono dela/)).toBeNull());
    await waitFor(() => expect(server.requests.some((r) => r.params?.organization_id === OWN_ORG)).toBe(true));
  });

  it("a 403 without a code keeps today's behaviour: no notice", async () => {
    server.override = denied("Você não tem acesso à organização");
    await openApp("/dashboard");
    await waitFor(() => expect(server.requests.some((r) => r.params?.organization_id === PERSONAL)).toBe(true));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 100)); });
    expect(screen.queryByText(/depende da assinatura de quem é dono dela/)).toBeNull();
  });

  it("decides by the code, not by the message text", async () => {
    server.override = denied({ code: "other_thing", message: "O acesso a esta conta depende da assinatura do dono" });
    await openApp("/dashboard");
    await waitFor(() => expect(server.requests.some((r) => r.params?.organization_id === PERSONAL)).toBe(true));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 100)); });
    expect(screen.queryByText(/depende da assinatura de quem é dono dela/)).toBeNull();
  });
});
