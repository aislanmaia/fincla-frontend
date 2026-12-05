// @vitest-environment jsdom
import { act, cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BRUNO, CAMILA, CARD_ID, PERSONAL, createFakeServer, openApp, setWidth, viewing } from "./appClientViewHarness.jsx";
import { viewedClientStore } from "../viewedClientStore.js";

/**
 * What `App` hands to the screens and to the drawer, and what of its own state survives a change of account.
 * The screens are doubles that record their props; the router, the session and the client view are real.
 */
const seen = vi.hoisted(() => ({ props: {}, mounts: {}, view: null }));
/** A double that records its props and which instance of it is mounted (a remount changes `instance`). */
const recorder = vi.hoisted(() => (name, useState, useClientView) => (props) => {
  const [instance] = useState(() => (seen.mounts[name] = (seen.mounts[name] ?? 0) + 1));
  const view = useClientView();
  seen.props[name] = { ...props, instance };
  seen.view = () => view;
  return null;
});
const double = vi.hoisted(() => (name) => async () => {
  const { useState } = await import("react");
  const { useClientView } = await import("../clientViewContext.js");
  return { [name.component]: recorder(name.key, useState, useClientView) };
});
vi.mock("../../../pages/AccountsPage.jsx", double({ component: "AccountsPage", key: "accounts" }));
vi.mock("../../../pages/TransacoesPage.jsx", double({ component: "TransacoesPage", key: "transactions" }));
vi.mock("../../../pages/DashboardPage.jsx", double({ component: "DashboardPage", key: "dashboard" }));
// The new shells of the card screens (FE-F07): `CardDetailPage` serves the three tabs, `CardHomePage` the card list.
vi.mock("../../cardDetail/CardDetailPage.jsx", double({ component: "CardDetailPage", key: "invoice" }));
vi.mock("../../cardHome/CardHomePage.jsx", double({ component: "CardHomePage", key: "cardHome" }));
vi.mock("../../planning/PlanningHub.jsx", double({ component: "PlanningHub", key: "planning" }));
vi.mock("../../novaTransacao/NovaTransacaoModal.jsx", double({ component: "NovaTransacaoModal", key: "modal" }));
/** The portfolio, standing in for the next task's buttons: switches the client inside the same `App`. */
vi.mock("../../../pages/consultant/ConsultantClientsPage.jsx", async () => {
  const { useClientView } = await import("../clientViewContext.js");
  const { BRUNO: id } = await import("./clientViewIds.js");
  return {
    ConsultantClientsPage: () => {
      const view = useClientView();
      return <button type="button" onClick={() => view.enterClient({ organizationId: id, clientName: "Bruno Lima", origin: "report" })}>enter Bruno</button>;
    },
  };
});

let server;
beforeEach(() => {
  seen.props = {};
  seen.mounts = {};
  window.localStorage.clear();
  window.sessionStorage.clear();
  viewedClientStore.clear();
  setWidth(1280);
  server = createFakeServer();
});
afterEach(cleanup);

const idle = (ms = 100) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
const invoicePath = `/cards/${CARD_ID}/invoices/2026/11`;

describe("R5 — who reconciles", () => {
  async function reconcileHandlers(app) {
    await app.go("/accounts");
    await waitFor(() => expect(seen.props.accounts?.organizationId).toBeTruthy());
    await app.go("/transactions");
    await waitFor(() => expect(seen.props.transactions?.organizationId).toBeTruthy());
    await app.go(invoicePath);
    await waitFor(() => expect(seen.props.invoice?.organizationId).toBeTruthy());
    const { accounts, transactions, invoice } = seen.props;
    return [accounts.onImportStatement, accounts.onContinueReconciliation, transactions.onReconcileStatement, invoice.onReconcileInvoice];
  }

  it("the consultant, in the client view", async () => {
    viewing(CAMILA);
    const handlers = await reconcileHandlers(await openApp("/accounts"));
    expect(handlers.map((h) => typeof h)).toEqual(["function", "function", "function", "function"]);
  });

  it("the owner, in the personal account", async () => {
    const handlers = await reconcileHandlers(await openApp("/accounts"));
    expect(handlers.map((h) => typeof h)).toEqual(["function", "function", "function", "function"]);
  });

  it("a member still does not", async () => {
    server.memberships = [[PERSONAL, "member"]];
    const handlers = await reconcileHandlers(await openApp("/accounts"));
    expect(handlers).toEqual([null, null, null, null]);
  });
});

describe("Lançar estorno (menu do cartão): onNewCardRefund(cardId)", () => {
  it("abre a Nova transação já como estorno neste cartão, sem compra ligada (D103), na tela inicial e nas três abas", async () => {
    const app = await openApp("/cards");
    await waitFor(() => expect(seen.props.cardHome?.organizationId).toBeTruthy());
    expect(typeof seen.props.cardHome.onNewCardRefund).toBe("function");
    await act(async () => { seen.props.cardHome.onNewCardRefund(CARD_ID); });
    await waitFor(() => expect(seen.props.modal.open).toBe(true));
    const pre = seen.props.modal.preConfig;
    expect(pre).toMatchObject({ tipo: "despesa", isEstorno: true, method: "credito", cartaoId: CARD_ID });
    expect(pre.refundOfTransactionId).toBeUndefined();
    expect(pre.refundLinkedTx).toBeUndefined();
    expect(app.router.state.location.search).toMatchObject({ fc_modal: "new-refund", fc_card: CARD_ID });
    expect(app.router.state.location.search.fc_tx).toBeUndefined();

    for (const [path, tab] of [[invoicePath, "invoices"], [`/cards/${CARD_ID}/transactions`, "ledger"], [`/cards/${CARD_ID}/commitments`, "commitments"]]) {
      await app.go(path);
      await waitFor(() => expect(seen.props.invoice?.tab).toBe(tab));
      expect(typeof seen.props.invoice.onNewCardRefund, tab).toBe("function");
    }
  });
});

describe("Lançar estorno (menu): nada da pré-configuração anterior vaza", () => {
  it("abrir o estorno da compra 77, sair navegando sem fechar e lançar estorno do menu: não leva nada da compra 77", async () => {
    const app = await openApp("/cards");
    await waitFor(() => expect(seen.props.cardHome?.organizationId).toBeTruthy());
    await act(async () => {
      seen.props.cardHome.onRefund({ card: { id: 1, public_id: CARD_ID }, transaction: { id: 77, description: "TV", value: { amount: "300.00", currency: "BRL" }, date: "2026-11-01T12:00:00", tags: {} } });
    });
    await waitFor(() => expect(seen.props.modal.preConfig?.refundOfTransactionId).toBe(77));
    expect(seen.props.modal.preConfig.refundLinkedTx).toBeTruthy();

    await app.go("/accounts");
    await app.go("/cards");
    await waitFor(() => expect(seen.props.cardHome?.organizationId).toBeTruthy());
    await act(async () => { seen.props.cardHome.onNewCardRefund(CARD_ID); });
    await waitFor(() => expect(seen.props.modal.preConfig?.cartaoId).toBe(CARD_ID));
    expect(seen.props.modal.preConfig).toEqual({ tipo: "despesa", isEstorno: true, method: "credito", cartaoId: CARD_ID });
  });

  it("recarregar ?fc_modal=new-refund&fc_card=X reabre como estorno neste cartão, sem compra ligada", async () => {
    await openApp(`/cards?fc_modal=new-refund&fc_card=${CARD_ID}`);
    await waitFor(() => expect(seen.props.modal?.open).toBe(true));
    await waitFor(() => expect(seen.props.modal.preConfig?.cartaoId).toBe(CARD_ID));
    expect(seen.props.modal.preConfig).toMatchObject({ tipo: "despesa", isEstorno: true, method: "credito", cartaoId: CARD_ID });
    expect(seen.props.modal.preConfig.refundOfTransactionId).toBeUndefined();
  });
});

describe("R5 — a conferência chega às quatro telas do cartão", () => {
  async function handlers() {
    const app = await openApp("/cards");
    const out = [];
    await waitFor(() => expect(seen.props.cardHome?.organizationId).toBeTruthy());
    out.push(seen.props.cardHome.onReconcileInvoice);
    for (const path of [invoicePath, `/cards/${CARD_ID}/transactions`, `/cards/${CARD_ID}/commitments`]) {
      await app.go(path);
      await waitFor(() => expect(seen.props.invoice?.organizationId).toBeTruthy());
      out.push(seen.props.invoice.onReconcileInvoice);
    }
    return out;
  }

  it("o consultor, no painel do cliente, recebe nas quatro", async () => {
    viewing(CAMILA);
    expect((await handlers()).map((h) => typeof h)).toEqual(Array(4).fill("function"));
  });

  it("o dono recebe nas quatro", async () => {
    expect((await handlers()).map((h) => typeof h)).toEqual(Array(4).fill("function"));
  });

  it("o membro não recebe em nenhuma", async () => {
    server.memberships = [[PERSONAL, "member"]];
    expect(await handlers()).toEqual(Array(4).fill(null));
  });
});

describe("A moldura do cartão (CardDetailPage) no App real", () => {
  const OTHER_CARD = "00000000-0000-4000-8000-0000000000bb";
  it("Faturas → Extrato → Compromissos mantém UMA montagem; outro cartão remonta", async () => {
    const app = await openApp(invoicePath);
    await waitFor(() => expect(seen.props.invoice?.tab).toBe("invoices"));
    const first = seen.props.invoice.instance;
    for (const [path, tab] of [[`/cards/${CARD_ID}/transactions`, "ledger"], [`/cards/${CARD_ID}/commitments`, "commitments"], [`/cards/${CARD_ID}/invoices/2026/10`, "invoices"]]) {
      await app.go(path);
      await waitFor(() => expect(seen.props.invoice.tab).toBe(tab));
      expect(seen.props.invoice.instance, path).toBe(first);
    }
    expect(seen.mounts.invoice).toBe(first);
    await app.go(`/cards/${OTHER_CARD}/transactions`);
    await waitFor(() => expect(seen.props.invoice.instance).not.toBe(first));
  });
});

describe("R1, R10 — every consumer gets the account on screen", () => {
  it("screens and drawer receive the client's organization", async () => {
    viewing(CAMILA);
    const app = await openApp("/accounts");
    await waitFor(() => expect(seen.props.accounts.organizationId).toBe(CAMILA));
    await app.go("/transactions");
    await app.go(invoicePath);
    await app.go("/planning/capacity");
    expect(["accounts", "transactions", "invoice", "planning", "modal"].map((n) => seen.props[n].organizationId)).toEqual(Array(5).fill(CAMILA));
    expect(seen.props.modal.open).toBe(false);
  });
});

describe("R8 — App state does not cross accounts", () => {
  async function toBruno(app) {
    await app.go("/consultant/clients");
    await userEvent.setup().click(await screen.findByText("enter Bruno"));
    await waitFor(() => expect(app.path()).toBe("/dashboard"));
    await app.go("/transactions");
    await waitFor(() => expect(seen.props.transactions?.organizationId).toBe(BRUNO));
  }

  it("the account filter, the drawer pre-fill and the simulation of one client are gone in the next", async () => {
    viewing(CAMILA);
    const app = await openApp("/transactions");
    await waitFor(() => expect(seen.props.transactions?.organizationId).toBe(CAMILA));
    await app.go("/planning/simulator");
    await act(async () => { seen.props.planning.simulation.setCenarios([{ id: 1, nome: "Carro da Camila", items: [] }]); });
    expect(seen.props.planning.simulation.cenarios).toHaveLength(1);
    await app.go("/transactions");
    const lateScope = seen.props.transactions.onAccountScopeChange;
    await act(async () => { lateScope("conta-da-camila"); });
    await act(async () => { seen.props.transactions.onNewTx(); });
    await waitFor(() => expect(seen.props.modal.preConfig).toEqual({ accountId: "conta-da-camila" }));

    await toBruno(app);
    expect(seen.props.modal.preConfig).toBeNull();
    // The account filter of the previous client, even reported late, does not pre-fill this one's entry.
    await act(async () => { lateScope("conta-da-camila"); });
    await act(async () => { seen.props.transactions.onNewTx(); });
    await waitFor(() => expect(seen.props.modal.open).toBe(true));
    expect(seen.props.modal.preConfig?.accountId).toBeUndefined();
    await app.go("/planning/simulator");
    expect(seen.props.planning.simulation.cenarios).toEqual([]);
  });

  it("a late answer that would fill the drawer (the purchase of a refund) is discarded", async () => {
    let release;
    const slow = new Promise((resolve) => { release = resolve; });
    server.override = async (r) => {
      if (r.url !== "/transactions/77") return undefined;
      await slow;
      return { data: { id: 77, type: "expense", description: "Compra da Camila", value: { amount: "10.00", currency: "BRL" }, payment_method: "pix", date: "2026-11-01T12:00:00", tags: [] } };
    };
    viewing(CAMILA);
    const app = await openApp("/transactions");
    await waitFor(() => expect(seen.props.transactions?.organizationId).toBe(CAMILA));
    await act(async () => {
      seen.props.transactions.onEditTx({ id: 78, type: "refund", refundOfTransactionId: 77, desc: "Estorno", val: 10, date: "01/11/2026" });
    });
    await waitFor(() => expect(server.requests.some((r) => r.url === "/transactions/77")).toBe(true));

    await toBruno(app);
    await act(async () => { release(); await idle(); });
    expect(seen.props.modal.preConfig).toBeNull();
  });

  it("a direct switch from one client to another (no consultant route between) starts the screens and the drawer over", async () => {
    viewing(CAMILA);
    const app = await openApp("/dashboard");
    await waitFor(() => expect(seen.props.dashboard?.organizationId).toBe(CAMILA));
    const before = { page: seen.props.dashboard.instance, modal: seen.props.modal.instance };
    await act(async () => { seen.view().enterClient({ organizationId: BRUNO, clientName: "Bruno Lima" }); });
    await waitFor(() => expect(seen.props.dashboard.organizationId).toBe(BRUNO));
    expect(app.path()).toBe("/dashboard");
    expect(seen.props.dashboard.instance).not.toBe(before.page);
    expect(seen.props.modal.instance).not.toBe(before.modal);
    expect(seen.props.modal.organizationId).toBe(BRUNO);
  });

  it("leaving goes back to where the consultant came from, and only then the choice is cleared", async () => {
    viewing(CAMILA);
    const app = await openApp("/transactions");
    await toBruno(app);
    // `useClientView()` as the banner will use it, read from what `App` publishes.
    const view = seen.view();
    expect(view.origin).toBe("report");
    await act(async () => { view.leaveClient(); });
    await waitFor(() => expect(app.path()).toBe(`/consultant/clients/${BRUNO}`));
    await waitFor(() => expect(window.sessionStorage.getItem("fincla_viewed_client")).toBeNull());
  });
});
