// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import apiClient from "../../../../../api/client";
import { getCreditCardInvoice, getInvoiceHistory, getFutureCommitments, listCreditCards, markInvoicePaid } from "../../../../../api/creditCards";
import { listTransactions } from "../../../../../api/transactions";
import cardFixture from "../../../../../api/__fixtures__/credit_card.example.json";
import invoiceFixture from "../../../../../api/__fixtures__/card_invoice.example.json";
import futureFixture from "../../../../../api/__fixtures__/card_future_commitments.example.json";
import recurringFixture from "../../../../../api/__fixtures__/recurring_charges.example.json";
import { DEMO_ORGANIZATION_ID, installDemoCardsApi, resetDemoCardsApi } from "../demoCardsApi.js";

const NOW = new Date(2026, 11, 3, 12, 0, 0); // 03/12/2026, data LOCAL
let demo;
let original;
const wire = async (path, params = {}) => (await apiClient.get(path, { params: { organization_id: DEMO_ORGANIZATION_ID, ...params } })).data;
const keysOf = (o) => Object.keys(o).sort();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  resetDemoCardsApi();
  original = apiClient.defaults.adapter;
  demo = installDemoCardsApi({ scenario: "demo" });
});
afterEach(() => { demo.uninstall(); vi.useRealTimers(); });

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

  it("pedido de OUTRA organização passa direto para o adaptador original; desinstalar devolve o original", async () => {
    const calls = [];
    demo.uninstall();
    apiClient.defaults.adapter = async (config) => { calls.push(config.url); return { status: 200, statusText: "", data: ["real"], headers: {}, config }; };
    const real = apiClient.defaults.adapter;
    demo = installDemoCardsApi({ scenario: "demo" });
    const mine = await apiClient.get("/credit-cards", { params: { organization_id: "org-real" } });
    expect(mine.data).toEqual(["real"]);
    expect(calls).toEqual(["/credit-cards"]);
    demo.uninstall();
    expect(apiClient.defaults.adapter).toBe(real);
    apiClient.defaults.adapter = original;
    demo = installDemoCardsApi({ scenario: "demo" });
  });

  it("cenário vazio: lista vazia e escrita recusada, nunca cartão inventado", async () => {
    demo.uninstall();
    demo = installDemoCardsApi({ scenario: "empty" });
    expect(await wire("/credit-cards")).toEqual([]);
    await expect(apiClient.post("/credit-cards", { organization_id: DEMO_ORGANIZATION_ID })).rejects.toMatchObject({ response: { status: 403 } });
  });
});
