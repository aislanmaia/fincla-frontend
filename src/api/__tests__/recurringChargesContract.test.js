/**
 * O contrato de `/v1/credit-cards/{id}/recurring-charges` (BE-1/BE-2), preso ao exemplo do backend.
 *
 * `recurring_charges.example.json` é cópia byte a byte de `fincla-api/docs/contracts/recurring_charges.example.json`.
 * O cliente NÃO desembrulha o dinheiro: a moeda é a resposta (cada valor chega `{amount, currency}`) e as regras do cartão
 * leem assim. Aqui se prova o que a tela deriva: totais, ordem, avisos, desfazer.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import apiClient from "../client";
import exemplo from "../__fixtures__/recurring_charges.example.json";
import { getRecurringCharges, updateRecurringCharge, ackRecurringChargeAlert, unackRecurringChargeAlert } from "../recurringCharges";
import { toCents } from "../../ui/features/cards/model/format.js";

vi.mock("../client", () => ({ default: { get: vi.fn(), patch: vi.fn(), post: vi.fn(), delete: vi.fn() } }));

const ORG = "org-1";
beforeEach(() => Object.values(apiClient).forEach((fn) => fn.mockReset()));

describe("GET recurring-charges", () => {
  it("chama a rota do cartão com a organização e o idioma, e devolve o corpo sem mexer no dinheiro", async () => {
    apiClient.get.mockResolvedValueOnce({ data: exemplo });
    const r = await getRecurringCharges(1, ORG, "pt-BR");
    expect(apiClient.get).toHaveBeenCalledWith("/credit-cards/1/recurring-charges", { params: { organization_id: ORG, locale: "pt-BR" } });
    expect(r).toEqual(exemplo);
    expect(r.monthly_total).toEqual({ amount: "238.10", currency: "BRL" });
  });
  it("sem idioma: não manda locale (o servidor usa pt-BR)", async () => {
    apiClient.get.mockResolvedValueOnce({ data: exemplo });
    await getRecurringCharges(1, ORG);
    expect(apiClient.get).toHaveBeenCalledWith("/credit-cards/1/recurring-charges", { params: { organization_id: ORG } });
  });
  it("erro do servidor sobe como erro, nunca vira lista vazia", async () => {
    const boom = { response: { status: 404 } };
    apiClient.get.mockRejectedValueOnce(boom);
    await expect(getRecurringCharges(1, ORG)).rejects.toBe(boom);
  });
});

describe("o que a tela deriva do exemplo", () => {
  const cents = (m) => toCents(m);
  it("monthly_total = Σ dos itens mensais; yearly_total = Σ yearly_amount (N53), em centavos", () => {
    const monthly = exemplo.items.filter((i) => i.cadence === "monthly").reduce((a, i) => a + cents(i.current_amount), 0);
    expect(monthly).toBe(cents(exemplo.monthly_total));
    expect(monthly).toBe(23810);
    const yearly = exemplo.items.reduce((a, i) => a + cents(i.yearly_amount), 0);
    expect(yearly).toBe(cents(exemplo.yearly_total));
    expect(yearly).toBe(305620);
  });
  it("low_usage_yearly = Σ yearly_amount dos marcados 'uso pouco'", () => {
    const low = exemplo.items.filter((i) => i.is_low_usage).reduce((a, i) => a + cents(i.yearly_amount), 0);
    expect(low).toBe(cents(exemplo.low_usage_yearly));
    expect(low).toBe(52560);
  });
  it("itens vêm por yearly_amount decrescente e o cliente não reordena", () => {
    const ys = exemplo.items.map((i) => cents(i.yearly_amount));
    expect([...ys].sort((a, b) => b - a)).toEqual(ys);
  });
  it("avisos: ordem price_increase, renews_soon, low_usage, stopped; só o stopped traz o item", () => {
    expect(exemplo.alerts.map((a) => a.type)).toEqual(["price_increase", "renews_soon", "low_usage", "stopped"]);
    expect(exemplo.alerts.filter((a) => a.item !== null).map((a) => a.type)).toEqual(["stopped"]);
    for (const a of exemplo.alerts.filter((x) => x.type !== "stopped")) expect(exemplo.items.some((i) => i.key === a.item_key)).toBe(true);
  });
  it("price_increase: impacto anual = diferença × 12 (R$ 59,90 − R$ 44,90 = R$ 180,00)", () => {
    const a = exemplo.alerts.find((x) => x.type === "price_increase");
    expect((cents(a.amount) - cents(a.previous_amount)) * 12).toBe(cents(a.yearly_impact));
  });
  it("renews_soon traz os dias; os outros não", () => {
    for (const a of exemplo.alerts) expect(a.due_in_days !== null).toBe(a.type === "renews_soon");
  });
  it("todo dinheiro do exemplo está na mesma moeda (a do cartão)", () => {
    const moneys = JSON.stringify(exemplo).match(/"currency":\s*"[A-Z]{3}"/g);
    expect(new Set(moneys).size).toBe(1);
  });
});

describe("PATCH e ack (Desfazer = o mesmo pedido com o valor contrário)", () => {
  it("PATCH manda só o que mudou e codifica a chave (com : e /)", async () => {
    apiClient.patch.mockResolvedValue({ data: exemplo.items[0] });
    await updateRecurringCharge(1, "series:abc/def", { is_low_usage: true }, ORG);
    expect(apiClient.patch).toHaveBeenCalledWith("/credit-cards/1/recurring-charges/series%3Aabc%2Fdef", { is_low_usage: true }, { params: { organization_id: ORG } });
    await updateRecurringCharge(1, "netflix", { dismissed: true }, ORG);
    expect(apiClient.patch).toHaveBeenLastCalledWith("/credit-cards/1/recurring-charges/netflix", { dismissed: true }, { params: { organization_id: ORG } });
  });
  it("PATCH devolve o item atualizado", async () => {
    apiClient.patch.mockResolvedValueOnce({ data: exemplo.items[2] });
    expect(await updateRecurringCharge(1, "academia", { is_low_usage: false }, ORG)).toEqual(exemplo.items[2]);
  });
  it("ack: POST trata, DELETE desfaz, mesmo caminho com o id codificado", async () => {
    const alert = exemplo.alerts[0];
    apiClient.post.mockResolvedValueOnce({ data: alert });
    apiClient.delete.mockResolvedValueOnce({ data: alert });
    const path = "/credit-cards/1/recurring-charges/alerts/price_increase%3Anetflix%3A2026-11/ack";
    expect(await ackRecurringChargeAlert(1, alert.id, ORG)).toEqual(alert);
    expect(apiClient.post).toHaveBeenCalledWith(path, undefined, { params: { organization_id: ORG } });
    expect(await unackRecurringChargeAlert(1, alert.id, ORG)).toEqual(alert);
    expect(apiClient.delete).toHaveBeenCalledWith(path, { params: { organization_id: ORG } });
  });
  it("erro do PATCH sobe (a tela mostra a mensagem da §6 sem mudar nada)", async () => {
    const boom = { response: { status: 404 } };
    apiClient.patch.mockRejectedValueOnce(boom);
    await expect(updateRecurringCharge(1, "x", { dismissed: true }, ORG)).rejects.toBe(boom);
  });
});
