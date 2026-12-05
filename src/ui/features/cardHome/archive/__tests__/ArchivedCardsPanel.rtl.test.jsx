// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { clearRequestMemory } from "../../../cards/model/hooks/requestKey.js";
import { installHttp, ok, fail } from "../../../cards/model/hooks/__tests__/httpDouble.js";
import { ArchivedCardsPanel } from "../ArchivedCardsPanel.jsx";

const money = (a) => ({ amount: Number(a).toFixed(2), currency: "BRL" });
const TRAVEL = { id: 5, description: "Travel", brand: "Visa", last4: "1093", currency: "BRL", color: "#7C3AED", closing_day: 30, due_day: 7, archived_at: "2026-11-28T15:00:00Z" };
const LONG = { id: 6, description: "Cartão Corporativo Viagens Internacionais", brand: "Visa", last4: "9087", currency: "BRL", color: "#0EA5E9", closing_day: 30, due_day: 7, archived_at: "2026-09-02T15:00:00Z" };
const row = (month, status, extra = {}) => ({ year: 2026, month, month_name: "x", total_amount: money(500), status, due_date: `2026-${String(month + 1).padStart(2, "0")}-07`, is_overdue: false, items_count: 3, invoice_id: 100 + month, ...extra });
const historyFor = { 5: [row(9, "paid", { paid_date: "2026-10-30" }), row(10, "paid", { paid_date: "2026-11-27" })], 6: [row(7, "paid", { paid_date: "2026-08-30" }), row(8, "paid", { paid_date: "2026-09-30" })] };
let http;
beforeEach(() => clearRequestMemory());
afterEach(() => { cleanup(); http?.uninstall(); });

function mount({ cards = [TRAVEL, LONG], isMobile = false, routes } = {}) {
  http = installHttp(routes ?? [{ match: /\/invoices\/current$/, reply: () => ok(null) }, { match: /\/credit-cards\/(\d+)\/invoices\/history$/, reply: (call) => ok({ monthly_data: historyFor[Number(call.path.match(/credit-cards\/(\d+)/)[1])] ?? [] }) }]);
  const onUnarchive = vi.fn(async () => ({ ok: true })); const onOpenCard = vi.fn(); const onClose = vi.fn();
  render(<ArchivedCardsPanel organizationId="o1" cards={cards} today="2026-12-02" isMobile={isMobile} onUnarchive={onUnarchive} onOpenCard={onOpenCard} onClose={onClose} />);
  return { onUnarchive, onOpenCard, onClose };
}

describe("ArchivedCardsPanel (TI.104, TI.105, D94)", () => {
  it("cabeçalho com a contagem e a frase de apoio", async () => {
    mount();
    expect(screen.getByRole("dialog", { name: "Cartões arquivados · 2" })).toBeInTheDocument();
    expect(screen.getByText("Fora da carteira e dos totais; o histórico continua")).toBeInTheDocument();
    await screen.findByText(/última fatura out\/26/);
  });

  it("a linha segue D94 caractere por caractere", async () => {
    mount();
    expect(await screen.findByText("arquivado em 28/11 · última fatura out/26 · paga")).toBeInTheDocument();
    expect(await screen.findByText("arquivado em 02/09 · última fatura ago/26 · paga")).toBeInTheDocument();
    expect(screen.getAllByTestId("archived-row")).toHaveLength(2);
  });

  it("nome longo vem inteiro no title (a tela corta com reticências)", () => {
    mount();
    expect(screen.getByText("Cartão Corporativo Viagens Internacionais ••9087")).toHaveAttribute("title", "Cartão Corporativo Viagens Internacionais ••9087");
  });

  it("enquanto o histórico chega, só 'arquivado em DD/MM'; se falha, nunca inventa a fatura", async () => {
    mount({ routes: [{ match: /history$/, reply: () => fail(500) }] });
    await waitFor(() => expect(screen.getAllByTestId("archived-meta").map((e) => e.textContent)).toEqual(["arquivado em 28/11", "arquivado em 02/09"]));
  });

  it("cartão arquivado sem nenhuma fatura: só a data de arquivamento", async () => {
    mount({ cards: [TRAVEL], routes: [{ match: /history$/, reply: () => ok({ monthly_data: [] }) }] });
    await waitFor(() => expect(screen.getByTestId("archived-meta").textContent).toBe("arquivado em 28/11"));
  });

  it("situação da última fatura em palavras: vencida", async () => {
    mount({ cards: [TRAVEL], routes: [{ match: /invoices\/current$/, reply: () => ok(null) }, { match: /history$/, reply: () => ok({ monthly_data: [row(10, "open", { due_date: "2026-11-17", is_overdue: true, days_overdue: 15 })] }) }] });
    expect(await screen.findByText("arquivado em 28/11 · última fatura out/26 · vencida")).toBeInTheDocument();
  });

  it("'Faturas' abre o cartão (sem escrita) e 'Desarquivar' chama onUnarchive daquele cartão", async () => {
    const { onOpenCard, onUnarchive } = mount();
    const user = userEvent.setup();
    const first = (await screen.findAllByTestId("archived-row"))[0];
    await user.click(within(first).getByRole("button", { name: "Faturas" }));
    expect(onOpenCard).toHaveBeenCalledWith(TRAVEL);
    await user.click(within(first).getByRole("button", { name: "Desarquivar" }));
    expect(onUnarchive).toHaveBeenCalledWith(TRAVEL);
  });

  it("falha ao desarquivar: 'Não foi possível desarquivar o cartão.' e o cartão continua na lista", async () => {
    http = installHttp([{ match: /\/invoices\/current$/, reply: () => ok(null) }, { match: /history$/, reply: () => ok({ monthly_data: [] }) }]);
    const onUnarchive = vi.fn(async () => ({ ok: false }));
    render(<ArchivedCardsPanel organizationId="o1" cards={[TRAVEL]} today="2026-12-02" onUnarchive={onUnarchive} onOpenCard={() => {}} onClose={() => {}} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Desarquivar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível desarquivar o cartão.");
    expect(screen.getAllByTestId("archived-row")).toHaveLength(1);
  });

  it("× fecha; celular vira folha com os mesmos botões", async () => {
    const { onClose } = mount({ isMobile: true });
    expect(screen.getByRole("dialog", { name: "Cartões arquivados · 2" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Desarquivar" })).toHaveLength(2);
    await userEvent.setup().click(screen.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  describe("§5: a lista ainda chega ou falhou", () => {
    const shell = (props) => render(<ArchivedCardsPanel organizationId="o1" cards={[]} today="2026-12-02" onUnarchive={vi.fn()} onOpenCard={vi.fn()} onClose={vi.fn()} {...props} />);

    it("carregando: esqueleto de 2 linhas, nenhuma linha de cartão, sem contagem inventada no título", () => {
      http = installHttp([]);
      shell({ status: "loading" });
      expect(screen.getByRole("dialog", { name: "Cartões arquivados" })).toBeInTheDocument();
      expect(screen.getAllByTestId("archived-skeleton-row")).toHaveLength(2);
      expect(screen.queryByTestId("archived-row")).toBeNull();
      expect(screen.queryByRole("button", { name: "Desarquivar" })).toBeNull();
    });

    it("falhou: 'Não foi possível carregar os cartões arquivados.' e 'Tentar de novo' refaz o pedido", async () => {
      http = installHttp([]);
      const onRetry = vi.fn();
      shell({ status: "error", onRetry });
      expect(screen.getByText("Não foi possível carregar os cartões arquivados.")).toBeInTheDocument();
      expect(screen.queryByTestId("archived-skeleton-row")).toBeNull();
      await userEvent.setup().click(screen.getByRole("button", { name: "Tentar de novo" }));
      expect(onRetry).toHaveBeenCalledTimes(1);
    });
  });
});
