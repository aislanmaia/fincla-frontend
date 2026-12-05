import { describe, expect, it } from "vitest";

import {
  CARD_COMMITMENTS_TAB_PATTERN,
  CARD_INVOICES_TAB_PATTERN,
  CARD_LEDGER_TAB_PATTERN,
  cardAllTransactionsPath,
  cardCommitmentsPath,
  cardLedgerLink,
  invoiceDashboardPath,
  isValidInvoiceParams,
} from "../invoiceRoute.js";
import * as invoiceRoute from "../invoiceRoute.js";
import { parseFinclaRootSearch } from "../finclaRootSearchSchema.js";
import { FC } from "../searchContract.js";

describe("rota do dashboard da fatura", () => {
  const cardId = "00000000-0000-4000-8000-000000000007";
  it("monta /cards/<cardId>/invoices/<year>/<month>", () => {
    expect(invoiceDashboardPath(cardId, 2026, 10)).toBe(`/cards/${cardId}/invoices/2026/10`);
  });

  it("as três abas do cartão têm um caminho cada, e a rota por fatura do Extrato saiu", () => {
    expect(CARD_INVOICES_TAB_PATTERN).toBe("invoices/$year/$month");
    expect(CARD_LEDGER_TAB_PATTERN).toBe("transactions");
    expect(CARD_COMMITMENTS_TAB_PATTERN).toBe("commitments");
    expect(invoiceRoute.INVOICE_ROUTE_PATTERN).toBeUndefined();
    expect(invoiceRoute.CARD_ALL_TRANSACTIONS_ROUTE_PATTERN).toBeUndefined();
    expect(invoiceRoute.CARD_COMMITMENTS_ROUTE_PATTERN).toBeUndefined();
    expect(cardAllTransactionsPath(cardId)).toBe(`/cards/${cardId}/transactions`);
    expect(cardCommitmentsPath(cardId)).toBe(`/cards/${cardId}/commitments`);
    expect(invoiceRoute.cardTransactionsPath).toBeUndefined();
    expect(invoiceRoute.CARD_TRANSACTIONS_ROUTE_PATTERN).toBeUndefined();
  });

  it("cardLedgerLink leva categoria, semana, busca e linha em destaque para o Extrato, só o que veio", () => {
    expect(cardLedgerLink(cardId, {})).toEqual({ to: `/cards/${cardId}/transactions`, search: {} });
    expect(cardLedgerLink(cardId, {
      invoice: { year: 2026, month: 9 }, categoryId: "cat-1", query: "Drogasil", week: { from: "2026-09-07", to: "2026-09-13" }, highlightTransactionId: 55,
    })).toEqual({
      to: `/cards/${cardId}/transactions`,
      search: { fc_inv: "2026-09", fc_lcat: "cat-1", fc_q: "Drogasil", fc_wk: "2026-09-07..2026-09-13", fc_row: "55" },
    });
  });

  it("cardLedgerLink descarta semana incompleta ou invertida", () => {
    expect(cardLedgerLink(cardId, { week: { from: "2026-09-13", to: "2026-09-07" } }).search).toEqual({});
    expect(cardLedgerLink(cardId, { week: { from: "2026-09-07" } }).search).toEqual({});
  });

  it("só aceita ano e mês inteiros e plausíveis", () => {
    expect(isValidInvoiceParams({ cardId, year: "2026", month: "10" })).toBe(true);
    expect(isValidInvoiceParams({ cardId, year: "2026", month: "13" })).toBe(false);
    expect(isValidInvoiceParams({ cardId, year: "abc", month: "1" })).toBe(false);
    expect(isValidInvoiceParams({ cardId: "7", year: "2026", month: "10" })).toBe(false);
    expect(isValidInvoiceParams({ cardId: "", year: "2026", month: "1" })).toBe(false);
  });
});

describe("?view=new", () => {
  it("aceita só o identificador público do cartão na URL", () => {
    const publicId = "00000000-0000-4000-8000-000000000007";
    expect(parseFinclaRootSearch({ view: "new", card: publicId }).card).toBe(publicId);
    expect(parseFinclaRootSearch({ view: "new", card: "7" }).card).toBeUndefined();
  });

  it("o ?view=new antigo (Hub clássico) é descartado: a chave não existe mais no contrato", () => {
    expect(parseFinclaRootSearch({ view: "new" }).view).toBeUndefined();
    expect(parseFinclaRootSearch({ view: "new", card: "00000000-0000-4000-8000-000000000007" }).view).toBeUndefined();
    expect(FC.VIEW).toBeUndefined();
  });
});
