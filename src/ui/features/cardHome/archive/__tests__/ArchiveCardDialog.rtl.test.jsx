// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ArchiveCardDialog } from "../ArchiveCardDialog.jsx";

const CARD = { id: 5, description: "Travel", brand: "Visa", last4: "1093", currency: "BRL" };
const counts = (invoices_count = 14, purchases_count = 212) => vi.fn(async () => ({ invoices_count, purchases_count }));
const mount = (props = {}) => {
  const onConfirm = props.onConfirm ?? vi.fn(async () => ({ ok: true }));
  const onClose = vi.fn();
  render(<ArchiveCardDialog card={CARD} loadCounts={counts()} onConfirm={onConfirm} onClose={onClose} {...props} />);
  return { onConfirm, onClose };
};
afterEach(cleanup);

describe("ArchiveCardDialog (TI.101, D93)", () => {
  it("título, frase de saída e as contagens reais em negrito", async () => {
    mount();
    expect(screen.getByRole("dialog", { name: "Arquivar Travel ••1093?" })).toBeInTheDocument();
    expect(screen.getByText("O cartão sai da carteira, do total “A pagar” e dos avisos.")).toBeInTheDocument();
    await screen.findByText("14 faturas");
    expect(screen.getByText("212 compras").tagName).toBe("B");
    const p = screen.getByTestId("archive-counts");
    expect(p.textContent).toBe("As 14 faturas e as 212 compras continuam em Transações e nos relatórios. Dá para desarquivar quando quiser.");
  });

  it("singular sem número ('A fatura e a compra') e zero continua plural ('as 0 compras')", async () => {
    const one = mount({ loadCounts: counts(1, 1) });
    await screen.findByText("fatura");
    expect(screen.getByTestId("archive-counts").textContent).toBe("A fatura e a compra continuam em Transações e nos relatórios. Dá para desarquivar quando quiser.");
    expect(screen.getByText("compra").tagName).toBe("B");
    cleanup();
    mount({ loadCounts: counts(1, 0) });
    await screen.findByText("fatura");
    expect(screen.getByTestId("archive-counts").textContent).toBe("A fatura e as 0 compras continuam em Transações e nos relatórios. Dá para desarquivar quando quiser.");
    void one;
  });

  it.each([["objeto vazio", {}], ["faturas null", { invoices_count: null, purchases_count: 4 }], ["compras null", { invoices_count: 3, purchases_count: null }], ["resposta null", null], ["texto", { invoices_count: "", purchases_count: "x" }]])("contagem ausente (%s): frase sem números, nunca 0", async (_n, payload) => {
    mount({ loadCounts: vi.fn(async () => payload) });
    await waitFor(() => expect(screen.getByTestId("archive-counts").textContent).toBe("As faturas e as compras continuam em Transações e nos relatórios. Dá para desarquivar quando quiser."));
  });

  it("com o pedido em voo, Esc e o véu não fecham", async () => {
    let release;
    const onConfirm = vi.fn(() => new Promise((resolve) => { release = resolve; }));
    const { onClose } = mount({ onConfirm });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Arquivar cartão" }));
    await screen.findByRole("button", { name: "Arquivando…" });
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("dialog").parentElement);
    expect(onClose).not.toHaveBeenCalled();
    release({ ok: true });
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it("celular com o pedido em voo: Esc não fecha a folha", async () => {
    let release;
    const onConfirm = vi.fn(() => new Promise((resolve) => { release = resolve; }));
    const { onClose } = mount({ onConfirm, isMobile: true });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Arquivar cartão" }));
    await user.keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();
    release({ ok: true });
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it("enquanto as contagens chegam a frase vem em esqueleto e 'Arquivar cartão' já funciona", async () => {
    let release;
    const loadCounts = vi.fn(() => new Promise((resolve) => { release = resolve; }));
    const { onConfirm } = mount({ loadCounts });
    expect(screen.getByTestId("archive-counts")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByTestId("archive-counts").textContent).not.toMatch(/\d/);
    expect(screen.getByRole("button", { name: "Arquivar cartão" })).toBeEnabled();
    release({ invoices_count: 3, purchases_count: 9 });
    await screen.findByText("3 faturas");
    await userEvent.setup().click(screen.getByRole("button", { name: "Arquivar cartão" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("contagens falharam: frase sem números e o botão continua", async () => {
    mount({ loadCounts: vi.fn(async () => { throw new Error("boom"); }) });
    await waitFor(() => expect(screen.getByTestId("archive-counts").textContent).toBe("As faturas e as compras continuam em Transações e nos relatórios. Dá para desarquivar quando quiser."));
    expect(screen.getByRole("button", { name: "Arquivar cartão" })).toBeEnabled();
  });

  it("fatura aberta ou vencida: avisa antes dos botões (TI.102)", async () => {
    mount({ pendingInvoice: { month: 11, totalCents: 116518 } });
    expect(screen.getByText("A fatura de novembro (R$ 1.165,18) ainda não está paga. Ela continua contando no saldo da conta que paga o cartão.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Arquivar cartão" })).toBeEnabled();
  });

  it("sem fatura pendente não mostra o aviso", () => {
    mount();
    expect(screen.queryByText(/ainda não está paga/)).toBeNull();
  });

  it("confirmar chama onConfirm uma vez (duplo clique não repete) e fecha ao dar certo", async () => {
    const onConfirm = vi.fn(() => new Promise((resolve) => setTimeout(() => resolve({ ok: true }), 20)));
    const { onClose } = mount({ onConfirm });
    const user = userEvent.setup();
    const button = screen.getByRole("button", { name: "Arquivar cartão" });
    await user.dblClick(button);
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("falha: a janela fica aberta com 'Não foi possível arquivar o cartão.'", async () => {
    const { onClose } = mount({ onConfirm: vi.fn(async () => ({ ok: false })) });
    await userEvent.setup().click(screen.getByRole("button", { name: "Arquivar cartão" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível arquivar o cartão.");
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Arquivar cartão" })).toBeEnabled();
  });

  it("Cancelar fecha sem arquivar", async () => {
    const { onConfirm, onClose } = mount();
    await userEvent.setup().click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("celular: folha com 'Arquivar cartão' de largura toda", () => {
    mount({ isMobile: true });
    expect(screen.getByRole("dialog", { name: "Arquivar Travel ••1093?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Arquivar cartão" })).toBeInTheDocument();
  });
});
