/**
 * O contrato de `GET /credit-cards/{id}/future-commitments`, com `by_invoice` (BE-3), preso ao exemplo do backend.
 *
 * `card_future_commitments.example.json` é cópia de `fincla-api/docs/contracts/card_future_commitments.example.json`
 * (cópia byte a byte, conferida com `cmp`; o BE-3 já está no backend). Aqui: o que a tela deriva do `by_invoice` (N57a/N57b/N8).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import apiClient from "../client";
import exemplo from "../__fixtures__/card_future_commitments.example.json";
import { getFutureCommitments } from "../creditCards";
import { forecastEntry, forecastParts } from "../../ui/features/cards/model/commitments.js";
import { futureInstallmentsCents } from "../../ui/features/cards/model/limit.js";
import { toCents } from "../../ui/features/cards/model/format.js";

vi.mock("../client", () => ({ default: { get: vi.fn() } }));
beforeEach(() => apiClient.get.mockReset());

const read = async (...extra) => {
  apiClient.get.mockResolvedValueOnce({ data: structuredClone(exemplo) });
  return getFutureCommitments(7, "org-1", 6, ...extra);
};

describe("by_invoice chega ao que a tela lê", () => {
  it("vem junto, na ordem do servidor (aberta, depois as previstas)", async () => {
    const r = await read(true, true);
    expect(r.by_invoice.map((e) => [e.invoice.year, e.invoice.month, e.status])).toEqual([[2026, 11, "open"], [2026, 12, "forecast"], [2027, 1, "forecast"], [2027, 2, "forecast"]]);
  });
  it("N57a: a 'já prevista' é dez/26 e o total é projected_total = R$ 1.201,17", async () => {
    const e = forecastEntry((await read()).by_invoice);
    expect(e.invoice).toEqual({ year: 2026, month: 12 });
    expect(e.totalCents).toBe(120117);
  });
  it("N57b: Parcelas 764,07 + Assinaturas 238,10 + Plano anual 199,00 = projected_total, ao centavo", async () => {
    const p = forecastParts(forecastEntry((await read()).by_invoice).entry);
    expect(p.parts.map((x) => [x.label, x.cents])).toEqual([["Parcelas", 76407], ["Assinaturas", 23810], ["Plano anual", 19900]]);
    expect(p.parts.reduce((a, x) => a + x.cents, 0)).toBe(120117);
    expect(p.consistent).toBe(true);
  });
  it("toda entrada do exemplo fecha: as partes somam projected_total", async () => {
    for (const e of (await read()).by_invoice) {
      const sum = ["installments_amount", "expected_recurring_amount"].reduce((a, k) => a + toCents(e[k]), 0)
        + (toCents(e.posted_amount) - toCents(e.installments_amount));
      expect(sum).toBe(toCents(e.projected_total));
    }
  });
  it("expected_recurring = mensal + anual esperados", async () => {
    for (const e of (await read()).by_invoice) expect(toCents(e.expected_monthly_amount) + toCents(e.expected_annual_amount)).toBe(toCents(e.expected_recurring_amount));
  });
  it("o inventário de parcelas de cada entrada soma installments_amount", async () => {
    for (const e of (await read()).by_invoice) expect(e.installments.reduce((a, i) => a + toCents(i.amount), 0)).toBe(toCents(e.installments_amount));
  });
  it("N8: Σ remaining_balance − parcelas das faturas open/closed/overdue = parcelas futuras (a prevista não desconta)", async () => {
    const r = await read(true, true);
    // 3.919,20 + 2.467,49 − 764,07 (a aberta) = 5.622,62
    expect(futureInstallmentsCents({ remainingBalance: r.remaining_balance, byInvoice: r.by_invoice })).toBe(562262);
  });
  it("remaining_balance incompleto = 'não sei' (null), nunca 0", async () => {
    const r = await read(true, true);
    expect(futureInstallmentsCents({ remainingBalance: { ...r.remaining_balance, complete: false }, byInvoice: r.by_invoice })).toBeNull();
  });
});

describe("chamadas antigas continuam iguais", () => {
  it("sem os opcionais, só manda organização e meses", async () => {
    await read();
    expect(apiClient.get).toHaveBeenCalledWith("/credit-cards/7/future-commitments", { params: { organization_id: "org-1", months: 6 } });
  });
  it("monthly_breakdown segue presente ao lado do by_invoice", async () => {
    const r = await read();
    expect(Array.isArray(r.monthly_breakdown)).toBe(true);
  });
});
