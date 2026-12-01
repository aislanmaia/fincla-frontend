// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ConsultantClientCard } from "../../consultant/ConsultantClientCard.jsx";
import { ConsultantClientReportHeader } from "../../consultant/ConsultantClientReportHeader.jsx";
import { ConsultantClientsTable } from "../../consultant/ConsultantClientsTable.jsx";
import { ClientViewContext } from "../clientViewContext.js";
import { viewedClientStore } from "../viewedClientStore.js";
import { ACCESS_LOST_MESSAGE } from "../viewedAccount.js";
import { CAMILA, PERSONAL, createFakeServer, openApp, setWidth, viewing } from "./appClientViewHarness.jsx";

const client = {
  organization_id: CAMILA,
  organization_name: "Família Camila",
  client_name: "Camila Duarte",
  health: 80,
  savings_pct: 20,
  debt_pct: 10,
  trend: "up",
  last_active: "2026-06-28",
  patrimonio: "8000.00",
};

afterEach(cleanup);

describe("Entrar no painel — wiring on the three surfaces", () => {
  const withView = (enterClient, ui) => render(<ClientViewContext.Provider value={{ enterClient }}>{ui}</ClientViewContext.Provider>);

  it.each([
    ["card", (props) => <ConsultantClientCard client={client} onOpenClient={props.open} />, "portfolio"],
    ["list", (props) => <table><tbody><tr><td><ConsultantClientsTable clients={[client]} onOpenClient={props.open} /></td></tr></tbody></table>, "portfolio"],
    ["report header", () => <ConsultantClientReportHeader client={client} />, "report"],
  ])("%s: enters THAT client with the right origin and does not open the report", async (_name, build, origin) => {
    const enterClient = vi.fn();
    const open = vi.fn();
    withView(enterClient, build({ open }));
    await userEvent.click(screen.getByRole("button", { name: "Entrar no painel de Camila Duarte" }));
    expect(enterClient).toHaveBeenCalledTimes(1);
    expect(enterClient).toHaveBeenCalledWith({ organizationId: CAMILA, clientName: "Camila Duarte", origin });
    expect(open).not.toHaveBeenCalled();
  });

  it("in the list it is the first action, before 'Avaliar com IA'", () => {
    withView(vi.fn(), <ConsultantClientsTable clients={[client]} onEvaluate={() => {}} />);
    const row = screen.getByRole("button", { name: /Entrar no painel de/ }).closest("div");
    const buttons = within(row).getAllByRole("button");
    expect(buttons[0]).toHaveAccessibleName("Entrar no painel de Camila Duarte");
    expect(buttons[1]).toHaveAttribute("title", "Avaliar com IA");
  });

  it("clicking the card elsewhere still opens the report", async () => {
    const open = vi.fn();
    withView(vi.fn(), <ConsultantClientCard client={client} onOpenClient={open} />);
    await userEvent.click(screen.getByText("Camila Duarte"));
    expect(open).toHaveBeenCalledWith(CAMILA);
  });
});

const idle = (ms = 150) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
let server;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  viewedClientStore.clear();
  window.localStorage.setItem("fincla_active_org_id", PERSONAL);
  window.localStorage.setItem("fincla_last_home", "consultant");
  setWidth(1280);
  server = createFakeServer();
});

describe("the shell in the client's panel (desktop)", () => {
  it("shows the band, hides Profile and the switcher, and the footer is the consultant's and inert", async () => {
    viewing(CAMILA);
    const app = await openApp("/dashboard");
    const band = await screen.findByTestId("client-view-band");
    expect(band).toHaveAttribute("role", "status");
    expect(band).toHaveTextContent("Você está no painel de Camila Duarte");
    expect(band).toHaveTextContent("O que você salvar altera a conta de Camila.");
    expect(within(band).getByRole("button", { name: "Voltar à minha carteira" })).toBeInTheDocument();

    expect(screen.queryByRole("button", { name: "Perfil" })).toBeNull();
    expect(screen.queryByText("Você está em")).toBeNull();
    expect(screen.queryByText("Área do consultor")).toBeNull();
    expect(screen.getByText("CONSULTOR")).toBeInTheDocument();
    expect(screen.getByText("Otávio Consultor")).toBeInTheDocument();

    await userEvent.click(screen.getByText("Otávio Consultor"));
    expect(app.path()).toBe("/dashboard");
    expect(screen.getByRole("button", { name: "Conta de Otávio Consultor" })).toBeDisabled();
  }, 60_000);

  it("⌘K does not offer Configurações", async () => {
    viewing(CAMILA);
    await openApp("/dashboard");
    await screen.findByTestId("client-view-band");
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    // The palette is open when its own items (not the menu's) are there.
    await screen.findByText("Metas");
    expect(screen.queryByText("Configurações")).toBeNull();
  }, 60_000);

  it("the band's button goes back to the portfolio", async () => {
    viewing(CAMILA);
    const app = await openApp("/dashboard");
    await userEvent.click(within(await screen.findByTestId("client-view-band")).getByRole("button", { name: "Voltar à minha carteira" }));
    await waitFor(() => expect(app.path()).toBe("/consultant/clients"));
    await waitFor(() => expect(screen.queryByTestId("client-view-band")).toBeNull());
  }, 60_000);

  it("outside the client's panel there is no band and Profile is there", async () => {
    await openApp("/dashboard");
    await screen.findByRole("button", { name: "Perfil" });
    expect(screen.queryByTestId("client-view-band")).toBeNull();
    expect(screen.queryByText("CONSULTOR")).toBeNull();
  }, 60_000);

  it("when the client cannot be opened: the message, retry and the way back", async () => {
    viewing(CAMILA);
    let failing = true;
    server.override = (r) => (failing && r.url === `/organizations/${CAMILA}` ? { status: 500, data: {} } : undefined);
    const app = await openApp("/accounts");
    expect(await screen.findByText("Não foi possível abrir o painel de Camila Duarte.")).toBeInTheDocument();
    expect(screen.getByTestId("client-view-band")).toBeInTheDocument();
    const asked = () => server.requests.filter((r) => r.url === `/organizations/${CAMILA}`).length;
    const before = asked();
    failing = false;
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(asked()).toBeGreaterThan(before));
    await waitFor(() => expect(screen.queryByText(/Não foi possível abrir/)).toBeNull());

    void app;
  }, 60_000);
});

describe("the way back from the failure state", () => {
  it("'Voltar à minha carteira' in the failure state opens the portfolio", async () => {
    viewing(CAMILA);
    server.override = (r) => (r.url === `/organizations/${CAMILA}` ? { status: 500, data: {} } : undefined);
    const app = await openApp("/accounts");
    const pending = await screen.findByTestId("client-view-pending");
    await waitFor(() => expect(pending).toHaveAttribute("data-status", "error"));
    await userEvent.click(within(pending).getByRole("button", { name: "Voltar à minha carteira" }));
    await waitFor(() => expect(app.path()).toBe("/consultant/clients"));
  }, 60_000);
});

describe("access lost", () => {
  it("lands on the portfolio with the notice, which can be dismissed", async () => {
    viewing(CAMILA);
    server.memberships = [[PERSONAL, "owner"]];
    const app = await openApp("/dashboard");
    expect(await screen.findByText(ACCESS_LOST_MESSAGE)).toBeInTheDocument();
    expect(app.path()).toBe("/consultant/clients");
    await userEvent.click(screen.getByRole("button", { name: "Dispensar aviso" }));
    expect(screen.queryByText(ACCESS_LOST_MESSAGE)).toBeNull();
  }, 60_000);
});

describe("the shell on a phone", () => {
  it("the band is the phone's, and 'Mais' has no Perfil", async () => {
    setWidth(390);
    viewing(CAMILA);
    await openApp("/dashboard");
    const band = await screen.findByTestId("client-view-band");
    expect(band).toHaveTextContent("No painel de");
    expect(band).toHaveTextContent("Camila Duarte");
    expect(within(band).getByRole("button", { name: "Voltar à carteira" })).toBeInTheDocument();
    await userEvent.click(within(screen.getByTestId("bottom-tab-bar")).getByRole("button", { name: "Mais" }));
    const items = await screen.findAllByTestId("more-item");
    expect(items.map((i) => i.textContent)).not.toContain("Perfil");
    expect(items.length).toBeGreaterThan(0);
    expect(screen.queryByText("Você está em")).toBeNull();
  }, 60_000);

  it("a long name is cut with an ellipsis and the way back never shrinks", async () => {
    setWidth(390);
    viewing(CAMILA, { clientName: "Maria Fernanda de Albuquerque Cavalcanti Montenegro Villa-Lobos" });
    await openApp("/dashboard");
    const band = await screen.findByTestId("client-view-band");
    const leave = within(band).getByRole("button", { name: "Voltar à carteira" });
    expect(leave.style.flexShrink).toBe("0");
    const name = screen.getByTitle(/Villa-Lobos/);
    expect(name.style.textOverflow).toBe("ellipsis");
    expect(name.style.whiteSpace).toBe("nowrap");
  }, 60_000);
});
