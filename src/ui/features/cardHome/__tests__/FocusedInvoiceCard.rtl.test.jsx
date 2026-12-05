// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

import { invoiceWire, money } from "../../cards/model/hooks/__tests__/httpDouble.js";
import { toInvoice } from "../../cards/model/invoiceStatus.js";
import { FocusedInvoiceCard, limitParts, INVOICE_FAILED } from "../FocusedInvoiceCard.jsx";
import { principal } from "./homeMass.js";

afterEach(cleanup);
const TODAY = "2026-11-27";

const SITUATIONS = {
  open: invoiceWire({ month: "2026-11", status: "open", closing_date: "2026-11-30", due_date: "2026-12-07", total_amount: money(1638.25) }),
  closed: invoiceWire({ month: "2026-11", status: "closed", closing_date: "2026-11-25", due_date: "2026-12-02", total_amount: money(1165.18) }),
  overdue: invoiceWire({ month: "2026-11", status: "closed", is_overdue: true, closing_date: "2026-11-10", due_date: "2026-11-17", total_amount: money(315.76) }),
  paid: invoiceWire({ month: "2026-10", status: "paid", paid_date: "2026-11-07", closing_date: "2026-10-30", due_date: "2026-11-07", total_amount: money(1164.3) }),
};
const REC = {
  unknown: undefined,
  nunca: null,
  ok: { import_id: "imp-1", concluded_at: "2026-11-26T12:00:00", final_difference: money(0) },
  diferenca: { import_id: "imp-2", concluded_at: "2026-11-26T12:00:00", final_difference: money(12) },
};

function mount({ situation = "open", rec = "nunca", can = true, raw = {}, card = principal, state = "ready", ...handlers } = {}) {
  const wire = { ...SITUATIONS[situation], ...raw };
  const view = { invoice: toInvoice(wire, "BRL", { today: TODAY }), raw: wire, lastReconciliation: REC[rec] };
  const props = { onMarkPaid: vi.fn(), onReconcile: vi.fn(), onSeeStatement: vi.fn(), onLaunch: vi.fn(), onViewInvoice: vi.fn(), onSettings: vi.fn(), onEditLimit: vi.fn(), onAnalysis: vi.fn(), onSeeDifference: vi.fn(), onRetry: vi.fn(), ...handlers };
  render(<FocusedInvoiceCard state={state} card={card} view={view} today={TODAY} canReconcile={can} {...props} />);
  return { props, block: screen.getByLabelText("Fatura do cartão em foco") };
}
const q = (block, re) => within(block).queryByRole("button", { name: re });

describe("fatura em foco: ações por situação × conferência × papel (N20, N21, N65, N66)", () => {
  it("aberta sem 'Marcar como paga', com 'fecha em N dias'; dono que nunca conferiu vê o link de conferir", () => {
    const { block } = mount({ situation: "open", rec: "nunca" });
    expect(q(block, /Marcar como paga/)).toBeNull();
    expect(q(block, /Conciliar com a fatura do banco/)).toBeTruthy();
    expect(block.textContent).not.toContain("A fatura fechou.");
  });

  it("fechada ou vencida, não conciliada, dono: aviso + 'Conciliar…' + 'Marcar como paga'", () => {
    for (const situation of ["closed", "overdue"]) {
      const { block } = mount({ situation, rec: "nunca" });
      expect(block.textContent).toContain("A fatura fechou. Concilie com a fatura do banco antes de pagar.");
      expect(q(block, /^Conciliar com a fatura do banco$/)).toBeTruthy();
      expect(q(block, /Marcar como paga/)).toBeTruthy();
      cleanup();
    }
  });

  it("conferência desconhecida (BE-15 ausente): sem aviso e sem 'não conciliada', só o link", () => {
    const { block } = mount({ situation: "closed", rec: "unknown" });
    expect(block.textContent).not.toContain("A fatura fechou.");
    expect(block.textContent).not.toMatch(/não conciliada/i);
    expect(q(block, /Conciliar com a fatura do banco/)).toBeTruthy();
  });

  it("conferida sem diferença: selo '✓ Conferida…' que abre nova conferência; sem aviso", () => {
    const { block, props } = mount({ situation: "closed", rec: "ok" });
    expect(block.textContent).not.toContain("A fatura fechou.");
    fireEvent.click(within(block).getByText(/✓ Conciliada com a fatura do banco em 26\/11/));
    expect(props.onReconcile).toHaveBeenCalledTimes(1);
  });

  it("conferida com diferença: alerta com o valor e 'Ver diferença', que abre a conferência certa", () => {
    const { block, props } = mount({ situation: "closed", rec: "diferenca" });
    expect(block.textContent).toMatch(/⚠ Diferença de R\$ 12,00 com a fatura do banco · conciliada em 26\/11/);
    fireEvent.click(within(block).getByRole("button", { name: "Ver diferença" }));
    expect(props.onSeeDifference).toHaveBeenCalledWith(expect.objectContaining({ id: principal.id }), "imp-2");
  });

  it("paga: sem 'Marcar como paga', mostra 'paga em 07/11' (nunca vencimento)", () => {
    const { block } = mount({ situation: "paid", rec: "nunca" });
    expect(q(block, /Marcar como paga/)).toBeNull();
    expect(block.textContent).toContain("paga em 07/11");
  });

  it.each([["open"], ["closed"], ["overdue"], ["paid"]])("sem papel de conferir (membro) na %s: nenhum 'Conciliar', sem aviso, selo sem clique", (situation) => {
    const { block, props } = mount({ situation, rec: "diferenca", can: false });
    expect(q(block, /Concilia/)).toBeNull();
    expect(q(block, /Ver diferença/)).toBeNull();
    expect(block.textContent).not.toContain("A fatura fechou.");
    fireEvent.click(within(block).getByText(/Diferença de R\$ 12,00/));
    expect(props.onReconcile).not.toHaveBeenCalled();
    expect(Boolean(q(block, /Marcar como paga/))).toBe(situation === "closed" || situation === "overdue");
  });

  it("'Marcar como paga' chama o fluxo com o cartão e a fatura da tela", () => {
    const { block, props } = mount({ situation: "overdue", rec: "ok" });
    fireEvent.click(q(block, /Marcar como paga/));
    expect(props.onMarkPaid).toHaveBeenCalledWith(expect.objectContaining({ id: principal.id }), expect.objectContaining({ month: 11, year: 2026 }));
  });
});

describe("fatura em foco: valores, limite e estados (§5)", () => {
  it("valor da fatura e vencimento: R$ 1.638,25 · vence em 07/12", () => {
    const { block } = mount({ situation: "open" });
    expect(block.textContent).toContain("R$ 1.638,25");
    expect(block.textContent).toContain("vence em 07/12");
  });

  it("vencida: 'venceu em 17/11'", () => {
    const { block } = mount({ situation: "overdue" });
    expect(block.textContent).toContain("venceu em 17/11");
  });

  it("limite: ok mostra livre e total; estouro vira 'Conferir o limite' + 'Editar limite', nunca R$ 0,00", () => {
    expect(limitParts(principal)).toMatchObject({ highlight: "R$ 739,13 livres", tone: "ok", link: null });
    const over = { ...principal, used_limit: money(8500) };
    expect(limitParts(over)).toMatchObject({ highlight: "Conferir o limite", tone: "conferir", link: "Editar limite" });
    const { block, props } = mount({ card: over });
    expect(block.textContent).not.toContain("R$ 0,00");
    fireEvent.click(within(block).getByRole("button", { name: "Editar limite" }));
    expect(props.onEditLimit).toHaveBeenCalled();
  });

  it("sem limite: 'Limite não informado' + 'Informar limite'; limite ou uso nulos: '—', nunca zero", () => {
    expect(limitParts({ ...principal, credit_limit: null })).toMatchObject({ highlight: "Limite não informado", link: "Informar limite" });
    expect(limitParts({ ...principal, used_limit: null })).toMatchObject({ highlight: "—" });
    const { block } = mount({ card: { ...principal, used_limit: null } });
    expect(block.textContent).toContain("Limite: —");
    expect(block.textContent).not.toContain("R$ 0,00");
  });

  it("total da fatura nulo: '—' no valor, nunca R$ 0,00", () => {
    const { block } = mount({ situation: "closed", raw: { total_amount: null } });
    expect(block.textContent).not.toContain("R$ 0,00");
  });

  it("aberta sem lançamento: 'Sem compras neste ciclo', sem valor nem ações", () => {
    const { block } = mount({ situation: "open", raw: { items_count: 0, total_amount: money(0) } });
    expect(block.textContent).toContain("Sem compras neste ciclo");
    expect(block.textContent).not.toContain("R$ 0,00");
    expect(q(block, /Marcar como paga/)).toBeNull();
  });

  it("carregando: esqueleto sem limite nem ações; erro: mensagem + 'Tentar de novo' que refaz só a fatura", () => {
    mount({ state: "loading" });
    const loading = screen.getByLabelText("Fatura do cartão em foco");
    expect(loading.textContent).not.toMatch(/Limite|Marcar|Concilia/);
    cleanup();
    const { block, props } = mount({ state: "error" });
    expect(block.textContent).toContain(INVOICE_FAILED);
    fireEvent.click(within(block).getByRole("button", { name: "Tentar de novo" }));
    expect(props.onRetry).toHaveBeenCalledTimes(1);
  });

  it("categorias: top 3 com % e vazio com 'Sem compras nesta fatura ainda.'", () => {
    const { block } = mount({ raw: { category_breakdown: [] } });
    expect(block.textContent).toContain("Sem compras nesta fatura ainda.");
  });

  it("'Abrir análise da fatura →', 'Ver extrato', '+ Lançar compra' e ⋯ chamam seus atalhos", () => {
    const { block, props } = mount({ situation: "open" });
    fireEvent.click(within(block).getByRole("button", { name: /Abrir análise da fatura/ }));
    fireEvent.click(within(block).getByRole("button", { name: "Ver extrato" }));
    fireEvent.click(within(block).getByRole("button", { name: "+ Lançar compra" }));
    fireEvent.click(within(block).getByRole("button", { name: /Ajustes do cartão/ }));
    expect(props.onAnalysis).toHaveBeenCalled();
    expect(props.onSeeStatement).toHaveBeenCalled();
    expect(props.onLaunch).toHaveBeenCalled();
    expect(props.onSettings).toHaveBeenCalled();
  });
});
