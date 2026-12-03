// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { DeleteCardDialog } from "../DeleteCardDialog.jsx";

const CARD = { id: 5, description: "Travel", brand: "Visa", last4: "1093", currency: "BRL" };
const counts = (i = 14, p = 212) => vi.fn(async () => ({ invoices_count: i, purchases_count: p }));
const mount = (props = {}) => {
  const onConfirm = props.onConfirm ?? vi.fn(async () => ({ ok: true }));
  const onClose = vi.fn(); const onArchiveInstead = vi.fn();
  render(<DeleteCardDialog card={CARD} loadCounts={counts()} onConfirm={onConfirm} onArchiveInstead={onArchiveInstead} onClose={onClose} {...props} />);
  return { onConfirm, onClose, onArchiveInstead };
};
afterEach(cleanup);

describe("DeleteCardDialog (TI.106, D95)", () => {
  it("título, o que se perde com as contagens reais e a sugestão de arquivar", async () => {
    mount();
    expect(screen.getByRole("alertdialog", { name: "Excluir Travel ••1093?" })).toBeInTheDocument();
    await screen.findByText("apaga as 14 faturas");
    expect(screen.getByTestId("delete-counts").textContent).toBe("Isto apaga as 14 faturas, com as datas de pagamento. As 212 compras continuam em Transações, mas sem cartão e sem fatura.");
    expect(screen.getByText("sem cartão e sem fatura").tagName).toBe("B");
    expect(screen.getByTestId("delete-archive-hint").textContent).toBe("Se você cancelou o cartão, prefira arquivar: guarda tudo e tira da carteira.");
  });

  it("contagens falharam: frase sem números e o botão continua", async () => {
    mount({ loadCounts: vi.fn(async () => { throw new Error("x"); }) });
    await waitFor(() => expect(screen.getByTestId("delete-counts").textContent).toBe("Isto apaga as faturas do cartão, com as datas de pagamento. As compras continuam em Transações, mas sem cartão e sem fatura."));
    expect(screen.getByRole("button", { name: "Excluir cartão" })).toBeEnabled();
  });

  it("singular sem número: 'apaga a fatura' e 'A compra continua'; zero continua plural", async () => {
    mount({ loadCounts: counts(1, 1) });
    await screen.findByText("apaga a fatura");
    expect(screen.getByTestId("delete-counts").textContent).toBe("Isto apaga a fatura, com as datas de pagamento. A compra continua em Transações, mas sem cartão e sem fatura.");
    expect(screen.getByText("compra").tagName).toBe("B");
    cleanup();
    mount({ loadCounts: counts(1, 0) });
    await screen.findByText("apaga a fatura");
    expect(screen.getByTestId("delete-counts").textContent).toContain("As 0 compras continuam");
  });

  it.each([["objeto vazio", {}], ["faturas null", { invoices_count: null, purchases_count: 4 }], ["compras null", { invoices_count: 3, purchases_count: null }], ["resposta null", null]])("contagem ausente (%s): frase sem números, nunca 0", async (_n, payload) => {
    mount({ loadCounts: vi.fn(async () => payload) });
    await waitFor(() => expect(screen.getByTestId("delete-counts")).not.toHaveAttribute("aria-busy"));
    expect(screen.getByTestId("delete-counts").textContent).toBe("Isto apaga as faturas do cartão, com as datas de pagamento. As compras continuam em Transações, mas sem cartão e sem fatura.");
  });

  it("celular: a folha também é alertdialog", () => {
    mount({ isMobile: true });
    expect(screen.getByRole("alertdialog", { name: "Excluir Travel ••1093?" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("com o pedido em voo, Esc e o véu não fecham (desktop e celular)", async () => {
    for (const isMobile of [false, true]) {
      let release;
      const onConfirm = vi.fn(() => new Promise((resolve) => { release = resolve; }));
      const { onClose } = mount({ onConfirm, isMobile });
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Excluir cartão" }));
      await user.keyboard("{Escape}");
      if (!isMobile) await user.click(screen.getByRole("alertdialog").parentElement);
      expect(onClose).not.toHaveBeenCalled();
      release({ ok: true });
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      cleanup();
    }
  });

  it("'arquivar' é um botão-link que leva ao arquivar, sem excluir", async () => {
    const { onArchiveInstead, onConfirm } = mount();
    await userEvent.setup().click(screen.getByRole("button", { name: "arquivar" }));
    expect(onArchiveInstead).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("confirmar exclui uma vez e fecha; não há Desfazer", async () => {
    const onConfirm = vi.fn(() => new Promise((resolve) => setTimeout(() => resolve({ ok: true }), 20)));
    const { onClose } = mount({ onConfirm });
    await userEvent.setup().dblClick(screen.getByRole("button", { name: "Excluir cartão" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Desfazer" })).toBeNull();
  });

  it("falha: fica aberta com 'Não foi possível excluir o cartão.'", async () => {
    const { onClose } = mount({ onConfirm: vi.fn(async () => ({ ok: false })) });
    await userEvent.setup().click(screen.getByRole("button", { name: "Excluir cartão" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível excluir o cartão.");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("Cancelar fecha sem excluir", async () => {
    const { onConfirm, onClose } = mount();
    await userEvent.setup().click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
