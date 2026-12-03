// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";

import { clearRequestMemory } from "../../cards/model/hooks/requestKey.js";
import { installHttp, ok, fail, money, card, invoiceWire } from "../../cards/model/hooks/__tests__/httpDouble.js";
import futuros from "../../../../api/__fixtures__/card_future_commitments.example.json";
import { CardHomePage } from "../CardHomePage.jsx";

let http;
beforeEach(() => {
  clearRequestMemory();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 27, 10, 0, 0));
});
afterEach(() => { cleanup(); http?.uninstall(); vi.useRealTimers(); });

const principal = card({ id: 1, public_id: "p1", description: "Principal", last4: "4821", color: "#7C3AED", closing_day: 30, due_day: 7 });
const loja = card({ id: 2, public_id: "p2", description: "Loja", last4: "7710", color: "#D97706", credit_limit: money(1000), used_limit: money(845.17), closing_day: 10, due_day: 17 });
const overdueBody = { count: 1, total_amount: { amount: "315.76", currency: "BRL" }, by_currency: [], oldest_due_date: "2026-11-17", items: [{ credit_card_id: 2, card_name: "Loja", invoice_id: 9, month: "2026-11", due_date: "2026-11-17", amount: { amount: "315.76", currency: "BRL" }, days_overdue: 10 }] };

const routes = (o = {}) => [
  { match: /\/credit-cards$/, reply: () => o.cards ?? ok([principal, loja]) },
  { match: /\/credit-cards\/overdue-invoices$/, reply: () => o.overdue ?? ok(overdueBody) },
  { match: /\/credit-cards\/1\/invoices\/current$/, reply: () => o.cur1 ?? ok(invoiceWire({ month: "2026-11", total_amount: money(1638.25) })) },
  { match: /\/credit-cards\/2\/invoices\/current$/, reply: () => o.cur2 ?? ok(invoiceWire({ month: "2026-12", closing_date: "2026-12-10", due_date: "2026-12-17", total_amount: money(529.41) })) },
  { match: /\/credit-cards\/1\/invoices\/2026\/11$/, reply: () => ok(invoiceWire({ month: "2026-11", total_amount: money(1638.25) })) },
  { match: /\/credit-cards\/1\/invoices\/2026\/10$/, reply: () => ok(invoiceWire({ month: "2026-10", status: "paid", total_amount: money(1164.3) })) },
  { match: /\/credit-cards\/2\/invoices\/2026\/11$/, reply: () => ok(invoiceWire({ month: "2026-11", status: "closed", is_overdue: true, due_date: "2026-11-17", total_amount: money(315.76) })) },
  { match: /\/credit-cards\/2\/invoices\/2026\/12$/, reply: () => ok(invoiceWire({ month: "2026-12", total_amount: money(529.41) })) },
  { match: /\/credit-cards\/\d+\/future-commitments$/, reply: () => o.future ?? ok(structuredClone(futuros)) },
  { match: /\/transactions$/, reply: () => o.tx ?? ok({ data: [], pagination: { total: 0 } }) },
];

const mount = () => render(<CardHomePage organizationId="org-1" navigate={() => {}} />);

describe("CardHomePage (FE-T03)", () => {
  it("sem nenhum cartão: o estado vazio, nunca blocos zerados", async () => {
    http = installHttp(routes({ cards: ok([]) }));
    mount();
    expect(await screen.findByText("Você ainda não tem cartões")).toBeTruthy();
    expect(screen.queryByText(/A pagar até/)).toBeNull();
  });

  it("lista de cartões falhou: erro com tentar de novo, não 'sem cartões'", async () => {
    http = installHttp(routes({ cards: fail(500) }));
    mount();
    expect(await screen.findByText("Não foi possível carregar seus cartões.")).toBeTruthy();
    expect(screen.queryByText("Você ainda não tem cartões")).toBeNull();
  });

  it("A pagar soma as vencidas e o foco dos cartões (tudo de hooks reais sobre HTTP)", async () => {
    http = installHttp(routes());
    mount();
    await waitFor(() => expect(screen.getByTestId("card-home-page")).toBeTruthy());
    expect(await screen.findByText(/A pagar até/)).toBeTruthy();
    expect(screen.getAllByText(/fatura/i).length).toBeGreaterThan(0);
  });

  it("uma fatura que não carregou: o total do A pagar não aparece e o erro nomeia o cartão", async () => {
    http = installHttp(routes({ cur2: fail(500) }));
    mount();
    expect(await screen.findByText(/Não foi possível somar as faturas de Loja/)).toBeTruthy();
    expect(screen.queryByText(/A pagar até/)).toBeNull();
  });

  it("compras recentes vazias: texto de vazio do cartão em foco", async () => {
    http = installHttp(routes());
    mount();
    const block = await screen.findByLabelText("Últimas compras");
    await waitFor(() => expect(within(block).getByText("Nenhuma compra neste cartão ainda.")).toBeTruthy());
  });
});
