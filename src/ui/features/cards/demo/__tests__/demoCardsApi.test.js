// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import axios from "axios";
import apiClient from "../../../../../api/client";
import { getCreditCardInvoice, getInvoiceHistory, getFutureCommitments, listCreditCards, markInvoicePaid } from "../../../../../api/creditCards";
import { listTransactions } from "../../../../../api/transactions";
import cardFixture from "../../../../../api/__fixtures__/credit_card.example.json";
import invoiceFixture from "../../../../../api/__fixtures__/card_invoice.example.json";
import futureFixture from "../../../../../api/__fixtures__/card_future_commitments.example.json";
import recurringFixture from "../../../../../api/__fixtures__/recurring_charges.example.json";
import { installmentLabel } from "../../model/installments.js";
import { DEMO_ORGANIZATION_ID, installDemoCardsApi, resetDemoCardsApi } from "../demoCardsApi.js";

const NOW = new Date(2026, 11, 3, 12, 0, 0); // 03/12/2026, data LOCAL
let demo;
const wire = async (path, params = {}) => (await apiClient.get(path, { params: { organization_id: DEMO_ORGANIZATION_ID, ...params } })).data;
const keysOf = (o) => Object.keys(o).sort();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  resetDemoCardsApi();
  demo = installDemoCardsApi({ scenario: "demo" });
});
afterEach(() => { demo.uninstall(); vi.useRealTimers(); });

describe("demoCardsApi: o ciclo é o da API (do fechamento anterior ao dia antes deste fechamento)", () => {
  it("fatura de dezembro: começa no dia do fechamento de novembro e termina um dia antes do de dezembro", async () => {
    const [card] = await wire("/credit-cards");
    const pad = (n) => String(n).padStart(2, "0");
    const invoice = await wire(`/credit-cards/${card.id}/invoices/2026/12`, { include_metrics: true });
    const day = card.closing_day;
    expect(invoice.spending_pace.cycle_start).toBe(`2026-11-${pad(Math.min(day, 30))}`);
    expect(invoice.spending_pace.cycle_end).toBe(`2026-12-${pad(day - 1)}`);
  });
});

describe("demoCardsApi: respostas de exemplo no formato da API", () => {
  it("cada resposta traz ao menos os campos do exemplo canônico (o contrato do FE)", async () => {
    const [card] = await wire("/credit-cards");
    expect(keysOf(card)).toEqual(expect.arrayContaining(keysOf(cardFixture)));
    const invoice = await wire(`/credit-cards/${card.id}/invoices/2026/12`, { include_metrics: true, include_changes: true });
    expect(keysOf(invoice)).toEqual(expect.arrayContaining(keysOf(invoiceFixture.invoice)));
    const history = await wire(`/credit-cards/${card.id}/invoices/history`, { months: 6, include_category_series: true, include_commitments: true });
    expect(keysOf(history.monthly_data[0])).toEqual(expect.arrayContaining(keysOf(invoiceFixture.history_item)));
    const future = await wire(`/credit-cards/${card.id}/future-commitments`, { months: 6, include_inventory: true, include_remaining: true });
    expect(keysOf(future)).toEqual(expect.arrayContaining(keysOf(futureFixture)));
    const recurring = await wire(`/credit-cards/${card.id}/recurring-charges`);
    expect(keysOf(recurring)).toEqual(expect.arrayContaining(keysOf(recurringFixture)));
  });

  it("dois cartões em reais, dinheiro sempre {amount, currency}", async () => {
    const cards = await listCreditCards(DEMO_ORGANIZATION_ID);
    expect(cards.map((c) => c.description)).toEqual(["Principal", "Viagens"]);
    const raw = await wire("/credit-cards");
    expect(raw.every((c) => c.credit_limit.currency === "BRL" && typeof c.credit_limit.amount === "string")).toBe(true);
  });

  it("a fatura soma os itens e bate com a linha do histórico e com a lista de lançamentos (valor, não só ocorrência)", async () => {
    const [card] = await wire("/credit-cards");
    const invoice = await getCreditCardInvoice(card.id, 2026, 12, DEMO_ORGANIZATION_ID);
    const cents = invoice.items.reduce((sum, i) => sum + Math.round(i.amount * 100), 0);
    expect(Math.round(invoice.total_amount * 100)).toBe(cents);
    const history = await getInvoiceHistory(card.id, DEMO_ORGANIZATION_ID, 6);
    const row = history.monthly_data.find((r) => r.year === 2026 && r.month === 12);
    expect(row.total_amount).toBe(invoice.total_amount);
    const listed = await listTransactions({ organization_id: DEMO_ORGANIZATION_ID, credit_card_id: card.id, invoice_id: invoice.invoice_id, limit: 100, page: 1 });
    expect(listed.data.reduce((sum, t) => sum + Math.round(t.value * 100), 0)).toBe(cents);
  });

  it("a fatura aberta é a do mês até o fechamento (03/12 < dia 20) e a anterior já está fechada ou paga", async () => {
    const [card] = await wire("/credit-cards");
    const history = await wire(`/credit-cards/${card.id}/invoices/history`, { months: 6 });
    const status = Object.fromEntries(history.monthly_data.map((r) => [`${r.year}-${r.month}`, r.status]));
    expect(status["2026-12"]).toBe("open");
    expect(["closed", "paid"]).toContain(status["2026-11"]);
    expect(status["2026-10"]).toBe("paid");
  });

  it("o histórico traz paid_date: a data de vencimento nas pagas, null nas que não estão pagas", async () => {
    const [card] = await wire("/credit-cards");
    const history = await wire(`/credit-cards/${card.id}/invoices/history`, { months: 6 });
    const paid = history.monthly_data.filter((r) => r.status === "paid");
    const notPaid = history.monthly_data.filter((r) => r.status !== "paid");
    expect(paid.length).toBeGreaterThan(0);
    expect(notPaid.length).toBeGreaterThan(0);
    for (const r of paid) expect(r.paid_date).toBe(r.due_date);
    for (const r of notPaid) expect(r.paid_date).toBeNull();
  });

  it("as parcelas futuras seguem a mesma série da fatura: a 4ª de 10 hoje é a 5ª no mês seguinte", async () => {
    const [card] = await wire("/credit-cards");
    const future = await getFutureCommitments(card.id, DEMO_ORGANIZATION_ID, 6, true, false);
    const byKey = Object.fromEntries(future.by_invoice.map((e) => [`${e.invoice.year}-${e.invoice.month}`, e]));
    const pick = (key) => byKey[key].installments.find((i) => i.description === "Notebook");
    expect(pick("2026-12").installment_number).toBe(4);
    expect(pick("2027-1").installment_number).toBe(5);
  });

  it("marcar a fatura como paga muda a resposta seguinte (estado em memória, nada de mock fixo)", async () => {
    const [card] = await wire("/credit-cards");
    const before = await wire(`/credit-cards/${card.id}/invoices/2026/11`);
    if (before.status === "paid") return; // hoje já paga: nada a marcar
    await markInvoicePaid(card.id, 2026, 11, DEMO_ORGANIZATION_ID, "2026-12-03");
    const after = await wire(`/credit-cards/${card.id}/invoices/2026/11`);
    expect(after.status).toBe("paid");
    expect(after.paid_date).toBe("2026-12-03");
  });

  it("pedido de OUTRA organização chega ao adaptador REAL do axios (o padrão é uma lista de nomes, não uma função)", async () => {
    demo.uninstall();
    expect(Array.isArray(apiClient.defaults.adapter)).toBe(true); // o padrão do axios, sem trocar por função
    const real = apiClient.defaults.adapter;
    const spy = vi.spyOn(axios, "getAdapter").mockImplementation(() => async (config) => ({ status: 200, statusText: "", data: ["real"], headers: {}, config }));
    demo = installDemoCardsApi({ scenario: "demo" });
    const other = await apiClient.get("/auth/me", { params: { organization_id: "org-real" } });
    expect(other.data).toEqual(["real"]);
    expect(spy).toHaveBeenCalledWith(real);
    spy.mockRestore();
    demo.uninstall();
    expect(apiClient.defaults.adapter).toBe(real);
    demo = installDemoCardsApi({ scenario: "demo" });
  });

  it("o pedido sem organização (auth, sessão) também segue para o adaptador real", async () => {
    const spy = vi.spyOn(axios, "getAdapter").mockImplementation(() => async (config) => ({ status: 200, statusText: "", data: { ok: true }, headers: {}, config }));
    expect((await apiClient.get("/auth/me")).data).toEqual({ ok: true });
    spy.mockRestore();
  });

  it("'hoje' é a data LOCAL: às 22h30 de 19/12 em São Paulo (já 20/12 em UTC, dia do fechamento) a fatura aberta ainda é a de dezembro", async () => {
    const tz = process.env.TZ;
    process.env.TZ = "America/Sao_Paulo";
    try {
      vi.setSystemTime(new Date("2026-12-20T01:30:00Z")); // 19/12 22:30 local
      const [card] = await wire("/credit-cards");
      const current = await wire(`/credit-cards/${card.id}/invoices/current`);
      expect(current.month).toBe("2026-12");
      expect(current.status).toBe("open");
    } finally {
      if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
    }
  });

  it("cenário vazio: lista vazia e escrita recusada, nunca cartão inventado", async () => {
    demo.uninstall();
    demo = installDemoCardsApi({ scenario: "empty" });
    expect(await wire("/credit-cards")).toEqual([]);
    await expect(apiClient.post("/credit-cards", { organization_id: DEMO_ORGANIZATION_ID })).rejects.toMatchObject({ response: { status: 403 } });
  });
});

describe("demoCardsApi: purchases_only (D1) como no contrato do BE", () => {
  it("08/12: o Curso de inglês é a compra mais recente do Viagens e aparece UMA vez, como 1/6, não como 6/6, 5/6…", async () => {
    vi.setSystemTime(new Date(2026, 11, 8, 12, 0, 0));
    resetDemoCardsApi();
    demo.uninstall();
    demo = installDemoCardsApi({ scenario: "demo" });
    const cards = await wire("/credit-cards");
    const viagens = cards.find((c) => c.description === "Viagens");
    const all = await wire("/transactions", { credit_card_id: viagens.id, limit: 100, sort_by: "date", sort_order: "desc" });
    const mine = await wire("/transactions", { credit_card_id: viagens.id, limit: 4, sort_by: "date", sort_order: "desc", purchases_only: true });
    const curso = mine.data.filter((r) => r.description === "Curso de inglês");
    expect(curso).toHaveLength(1);
    expect(mine.data[0].description).toBe("Curso de inglês");
    expect(curso[0].installment_info[0]).toMatchObject({ installment_number: 1, total_installments: 6 });
    expect(installmentLabel(1, 6)).toBe("1/6 · faltam 5");
    // ordem pela data da compra e total em compras (não em parcelas)
    const days = mine.data.map((r) => r.installment_info?.[0]?.purchase_date ?? r.date.slice(0, 10));
    expect(days).toEqual([...days].sort().reverse());
    expect(all.pagination.total).toBeGreaterThan(mine.pagination.total);
    const everything = await wire("/transactions", { credit_card_id: viagens.id, limit: 100, purchases_only: true });
    expect(everything.pagination.total).toBe(all.data.filter((r) => !r.installment_info || r.installment_info[0].installment_number === 1).length);
  });
});
