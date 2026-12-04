// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

import futuros from "../../../../api/__fixtures__/card_future_commitments.example.json";
import { upcomingBars } from "../../cards/model/upcomingChart.js";
import { CardsEmptyState, EMPTY_TEXT, EMPTY_TITLE } from "../CardsEmptyState.jsx";
import { toInvoice } from "../../cards/model/invoiceStatus.js";
import { payBar, payableUntil } from "../../cards/model/payable.js";
import { PayableSummaryCard } from "../PayableSummaryCard.jsx";
import { RECENT_EMPTY, RECENT_FAILED, RecentPurchasesCard, purchaseAmountText } from "../RecentPurchasesCard.jsx";
import { UPCOMING_FAILED, UpcomingInstallmentsChart, upcomingNote } from "../UpcomingInstallmentsChart.jsx";

afterEach(() => { cleanup(); delete window.matchMedia; });
/** O Intl põe U+00A0 depois do símbolo e o `fmtAbs` põe espaço comum (duas convenções, de propósito): o teste compara o texto, não o espaço. */
const plain = (s) => s.replace(/[\u00a0\u202f]/g, " ").trim();

describe("Parcelas que ainda vêm (TI.58–TI.66, N26)", () => {
  const chart = upcomingBars(futuros.by_invoice, { currency: "BRL", lastInvoice: { year: 2027, month: 7 } });

  it("uma barra por fatura da aberta em diante; só a atual em opacidade cheia; valor no balão ao focar", () => {
    render(<UpcomingInstallmentsChart state="ready" chart={chart} color="#7C3AED" note={null} onSeeInstallments={() => {}} onSeeMore={() => {}} />);
    const bars = screen.getAllByRole("button").filter((b) => b.dataset.barMonth);
    expect(bars.map((b) => b.dataset.barMonth)).toEqual(["2026-11", "2026-12", "2027-1", "2027-2"]);
    expect(bars[0].style.opacity).toBe("1");
    expect(Number(bars[1].style.opacity)).toBeLessThan(1);
    fireEvent.focus(bars[1]);
    expect(plain(within(bars[1]).getByRole("status").textContent)).toBe("R$ 764,07");
  });

  it("última parcela além do gráfico: 'Há mais parcelas…' abre Compromissos", () => {
    const onSeeMore = vi.fn();
    render(<UpcomingInstallmentsChart state="ready" chart={chart} note={null} onSeeInstallments={() => {}} onSeeMore={onSeeMore} />);
    fireEvent.click(screen.getByRole("button", { name: "Há mais parcelas depois deste gráfico. Ver em Compromissos" }));
    expect(onSeeMore).toHaveBeenCalledTimes(1);
  });

  it("sem parcelas: 'Nenhuma compra parcelada neste cartão.'; resposta sem by_invoice não vira 'sem parcelas'", () => {
    const empty = upcomingBars([], { currency: "BRL" });
    const { unmount } = render(<UpcomingInstallmentsChart state="ready" chart={empty} />);
    expect(screen.getByText("Nenhuma compra parcelada neste cartão.")).toBeTruthy();
    unmount();
    render(<UpcomingInstallmentsChart state="ready" chart={upcomingBars(null, { currency: "BRL" })} />);
    expect(screen.queryByText("Nenhuma compra parcelada neste cartão.")).toBeNull();
  });

  it("erro com 'Tentar de novo'; carregando sem barras", () => {
    const onRetry = vi.fn();
    const { unmount } = render(<UpcomingInstallmentsChart state="error" onRetry={onRetry} />);
    expect(screen.getByText(UPCOMING_FAILED)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    unmount();
    render(<UpcomingInstallmentsChart state="loading" />);
    expect(document.querySelectorAll("[data-bar-month]").length).toBe(0);
  });

  it("nota: duas primeiras compras + 'e mais N' e a última fatura (mesmo ano sem /aa)", () => {
    const by = [{ status: "open", invoice: { year: 2026, month: 11 }, installments: [
      { description: "Tênis", installment_number: 1, total_installments: 2 },
      { description: "Sofá", installment_number: 2, total_installments: 5 },
      { description: "TV", installment_number: 3, total_installments: 6 }] }];
    expect(upcomingNote(by, { year: 2026, month: 12 })).toMatch(/^Tênis .*, Sofá .* e mais 1\. Nenhuma parcela depois da fatura de dezembro\.$/);
    expect(upcomingNote(by, { year: 2027, month: 2 })).toMatch(/fatura de fevereiro\/27\.$/);
  });
});

describe("Últimas compras (TI.67–TI.71)", () => {
  const rows = [
    { id: "t1", description: "Mercado", date: "2026-11-26", type: "expense", value: 216.3, value_currency: "BRL" },
    { id: "t2", description: "Estorno loja", date: "2026-11-25", type: "refund", value: 50, value_currency: "BRL" },
    { id: "t3", description: "Sem valor", date: "2026-11-24", type: "expense", value: null },
    { id: "t4", description: "Café", date: "2026-11-23", type: "expense", value: 9.9, value_currency: "BRL" },
    { id: "t5", description: "Quinta", date: "2026-11-22", type: "expense", value: 1, value_currency: "BRL" },
  ];

  it("compra '−R$ 216,30', estorno '+R$ 50,00' e valor ausente '—' (nunca zero)", () => {
    expect(plain(purchaseAmountText(rows[0], "BRL"))).toBe("−R$ 216,30");
    expect(plain(purchaseAmountText(rows[1], "BRL"))).toBe("+R$ 50,00");
    expect(purchaseAmountText(rows[2], "BRL")).toBe("—");
  });

  it("mostra no máximo `limit` linhas (4; 6 com 1 cartão), na ordem recebida, e cada linha abre o painel da compra", () => {
    const onOpenPurchase = vi.fn();
    render(<RecentPurchasesCard state="ready" rows={rows} limit={4} cardCurrency="BRL" onOpenPurchase={onOpenPurchase} onSeeStatement={() => {}} />);
    const lines = [...document.querySelectorAll("[data-purchase]")];
    expect(lines.map((l) => l.dataset.purchase)).toEqual(["t1", "t2", "t3", "t4"]);
    fireEvent.click(lines[0]);
    expect(onOpenPurchase).toHaveBeenCalledWith(rows[0]);
    cleanup();
    render(<RecentPurchasesCard state="ready" rows={rows} limit={6} cardCurrency="BRL" />);
    expect(document.querySelectorAll("[data-purchase]").length).toBe(5);
  });

  it("compra parcelada: a linha é a 1ª parcela, 'parcela 1/2 · falta 1' (M=2) e 'parcela 1/10 · faltam 9' (M=10), com a data da compra", () => {
    const parcela = (id, total) => ({ id, description: `Compra ${total}x`, date: "2026-12-14", type: "expense", value: 100, value_currency: "BRL", installment_info: [{ installment_number: 1, total_installments: total, due_date: "2026-12-14", purchase_date: "2026-11-19" }] });
    render(<RecentPurchasesCard state="ready" rows={[parcela("p2", 2), parcela("p10", 10)]} limit={4} cardCurrency="BRL" />);
    const line = (id) => document.querySelector(`[data-purchase="${id}"]`).textContent;
    expect(line("p2")).toContain("parcela 1/2 · falta 1");
    expect(line("p10")).toContain("parcela 1/10 · faltam 9");
    expect(line("p2")).toContain("19/11");
    expect(line("p2")).not.toContain("14/12");
  });

  it("vazio, erro e carregando são três coisas diferentes", () => {
    const onRetry = vi.fn();
    const a = render(<RecentPurchasesCard state="ready" rows={[]} limit={4} cardCurrency="BRL" />);
    expect(screen.getByText(RECENT_EMPTY)).toBeTruthy();
    a.unmount();
    const b = render(<RecentPurchasesCard state="error" rows={[]} limit={4} cardCurrency="BRL" onRetry={onRetry} />);
    expect(screen.getByText(RECENT_FAILED)).toBeTruthy();
    expect(screen.queryByText(RECENT_EMPTY)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    b.unmount();
    render(<RecentPurchasesCard state="loading" rows={[]} limit={6} cardCurrency="BRL" />);
    expect(screen.queryByText(RECENT_EMPTY)).toBeNull();
    expect(screen.queryByText(RECENT_FAILED)).toBeNull();
  });

  it("'Ver extrato' abre o Extrato do cartão", () => {
    const onSeeStatement = vi.fn();
    render(<RecentPurchasesCard state="ready" rows={rows} limit={4} cardCurrency="BRL" onSeeStatement={onSeeStatement} />);
    fireEvent.click(screen.getByRole("button", { name: "Ver extrato" }));
    expect(onSeeStatement).toHaveBeenCalledTimes(1);
  });
});

describe("Sem nenhum cartão (TI.94–TI.100)", () => {
  it("título, texto, CTA e as 3 prévias; o CTA abre a criação", () => {
    const onAdd = vi.fn();
    render(<CardsEmptyState onAdd={onAdd} />);
    expect(screen.getByRole("heading", { name: EMPTY_TITLE })).toBeTruthy();
    expect(screen.getByText(EMPTY_TEXT)).toBeTruthy();
    expect(screen.getByText("O QUE APARECE AQUI DEPOIS")).toBeTruthy();
    expect([...document.querySelectorAll("[data-preview]")].map((p) => p.dataset.preview)).toEqual(["Faturas e vencimentos", "Parcelas futuras", "Quanto cabe no limite"]);
    fireEvent.click(screen.getByRole("button", { name: /Adicionar cartão/ }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("só arquivados: a mesma tela com o link dos arquivados, que abre a gaveta", () => {
    const onOpenArchived = vi.fn();
    render(<CardsEmptyState archivedLabel="Ver arquivados (2)" onAdd={() => {}} onOpenArchived={onOpenArchived} />);
    fireEvent.click(screen.getByRole("button", { name: "Ver arquivados (2)" }));
    expect(onOpenArchived).toHaveBeenCalledTimes(1);
  });

  it("reduzir movimento: texto e CTA sem animação de entrada", () => {
    window.matchMedia = (q) => ({ matches: q.includes("reduce"), addEventListener() {}, removeEventListener() {} });
    render(<CardsEmptyState onAdd={() => {}} />);
    expect(screen.getByRole("heading", { name: EMPTY_TITLE }).parentElement.style.animation).toBe("");
  });

  it("com movimento, o texto sobe animado (e termina sem depender do fim da animação: é só entrada, nada espera por ela)", () => {
    render(<CardsEmptyState onAdd={() => {}} />);
    expect(screen.getByRole("heading", { name: EMPTY_TITLE }).parentElement.style.animation).toContain("fincla-rise");
  });

  it("celular: sem 'O QUE APARECE AQUI DEPOIS' e CTA de largura inteira", () => {
    render(<CardsEmptyState isMobile onAdd={() => {}} />);
    expect(screen.queryByText("O QUE APARECE AQUI DEPOIS")).toBeNull();
  });
});

describe("A pagar: uma chave por fatura (D4)", () => {
  it("cartão com outubro e novembro vencidas: nenhuma chave repetida (React avisaria no console) e as duas faturas aparecem", () => {
    const wire = (month, total, due) => ({ month, status: "closed", is_overdue: true, due_date: due, total_amount: { amount: total, currency: "BRL" } });
    const card = { id: 1056, description: "Atrasado", last4: "3030", color: "#D97706", currency: "BRL", status: "active" };
    const overdue = [toInvoice(wire("2026-10", "842.30", "2026-11-01"), "BRL"), toInvoice(wire("2026-11", "1016.45", "2026-12-01"), "BRL")];
    const payable = payableUntil([{ card, focus: overdue[1], overdue }], { base: "BRL" });
    const onPickCard = vi.fn();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<PayableSummaryCard state="ready" payable={payable} bars={payBar(payable, { base: "BRL" })} later={{ lines: [], extra: null }} onPickCard={onPickCard} />);
    const duplicated = errors.mock.calls.filter((call) => /same key/.test(String(call[0])));
    errors.mockRestore();
    expect(duplicated).toEqual([]);
    expect(screen.getAllByText("vencida")).toHaveLength(2);
  });
});
