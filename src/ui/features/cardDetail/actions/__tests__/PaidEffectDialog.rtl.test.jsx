// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { T } from "../../../../tokens.js";
import { paidInvoiceEffects } from "../../../cards/model/moveInstallment.js";
import { PaidEffectDialog } from "../PaidEffectDialog.jsx";

afterEach(cleanup);
// Excluir a parcela 2/10 do Notebook (R$ 489,90) que está na fatura de outubro, paga em 07/11 (R$ 1.164,30), conferida.
const effects = paidInvoiceEffects({
  deltas: { "2026-10": -48990 },
  before: { "2026-10": { cents: 116430, status: "paid", paidDate: "2026-11-07", reconciled: true, paidAccountId: "acc-1" } },
  accountNames: { "acc-1": "Itaú corrente" },
  currency: "BRL",
});
const setup = (props = {}) => {
  const onConfirm = vi.fn();
  const onClose = vi.fn();
  render(<PaidEffectDialog title="Excluir Notebook Dell?" effects={effects} onConfirm={onConfirm} onClose={onClose} {...props} />);
  return { onConfirm, onClose };
};

describe("PaidEffectDialog: confirmar exclusão com fatura paga (JN.24, N36a)", () => {
  it("título, as linhas de efeito de cada fatura paga na ordem e os dois botões", () => {
    setup();
    expect(screen.getByRole("dialog", { name: "Excluir Notebook Dell?" })).toBeInTheDocument();
    const lines = screen.getAllByTestId("paid-effect-line").map((el) => el.textContent);
    expect(lines).toEqual([
      "A fatura de outubro (paga) passa a somar R$ 674,40.",
      "O saldo da conta Itaú corrente muda +R$ 489,90 desde 07/11.",
      "A fatura de outubro foi conciliada com a do banco e deixa de bater.",
    ]);
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Excluir a compra" })).toHaveStyle({ background: T.redDeep, color: "#fff" });
  });

  it("confirmar chama onConfirm uma vez; Cancelar e Esc só fecham", async () => {
    const { onConfirm, onClose } = setup();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Excluir a compra" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("em andamento o botão espera e um 2º clique não confirma de novo; o erro aparece com a janela aberta", async () => {
    const { onConfirm } = setup({ busy: true, error: "Não foi possível excluir a compra." });
    expect(screen.getByRole("button", { name: "Excluindo…" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível excluir a compra.");
    await userEvent.setup().click(screen.getByRole("button", { name: "Excluindo…" }));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("celular: folha nativa com o mesmo título e botão de largura toda", () => {
    setup({ isMobile: true });
    expect(screen.getByRole("dialog", { name: "Excluir Notebook Dell?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Excluir a compra" })).toHaveStyle({ height: "48px", width: "100%" });
  });
});
