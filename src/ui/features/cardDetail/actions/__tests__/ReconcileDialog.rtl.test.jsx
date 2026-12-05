// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ReconcileDialog } from "../ReconcileDialog.jsx";

afterEach(cleanup);
const CARD = { id: 12, description: "Principal", brand: "Visa", last4: "4821", currency: "BRL" };
const setup = (props = {}) => {
  const onFile = vi.fn();
  const onClose = vi.fn();
  render(<ReconcileDialog card={CARD} onFile={onFile} onClose={onClose} {...props} />);
  return { onFile, onClose };
};
const pdf = () => new File(["%PDF"], "fatura.pdf", { type: "application/pdf" });

describe("ReconcileDialog: Conciliar fatura (JN.21)", () => {
  it("título sem o mês, o cartão, o envio e o que a tela mostra depois de ler", () => {
    setup();
    expect(screen.getByRole("dialog", { name: "Conciliar fatura" })).toBeInTheDocument();
    expect(screen.getByText("Principal ••4821")).toBeInTheDocument();
    expect(screen.getByText("Enviar o PDF ou a planilha da fatura do banco")).toBeInTheDocument();
    expect(screen.getByText("ou arraste o arquivo para cá")).toBeInTheDocument();
    expect(screen.getByText("Depois de ler, a tela mostra")).toBeInTheDocument();
    expect(screen.getAllByTestId("reconcile-group").map((g) => g.textContent)).toEqual(["Só no banco", "Só no Fincla", "Valor diferente"]);
    expect(screen.getByText("Cada grupo tem a ação ao lado (lançar, excluir, corrigir valor), com Desfazer.")).toBeInTheDocument();
  });

  it("escolher um arquivo entrega o arquivo uma vez", async () => {
    const { onFile } = setup();
    const file = pdf();
    await userEvent.setup().upload(screen.getByLabelText("Enviar o PDF ou a planilha da fatura do banco"), file);
    expect(onFile).toHaveBeenCalledTimes(1);
    expect(onFile).toHaveBeenCalledWith(file);
  });

  it("soltar um arquivo na área entrega o arquivo; mais de um de uma vez não entrega nenhum", () => {
    const { onFile } = setup();
    const zone = screen.getByTestId("reconcile-dropzone");
    const drop = (files) => { const event = createEvent.drop(zone); Object.defineProperty(event, "dataTransfer", { value: { files } }); fireEvent(zone, event); };
    drop([pdf(), pdf()]);
    expect(onFile).not.toHaveBeenCalled();
    drop([pdf()]);
    expect(onFile).toHaveBeenCalledTimes(1);
  });

  it("Esc e Cancelar fecham sem entregar arquivo", async () => {
    const { onFile, onClose } = setup();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onFile).not.toHaveBeenCalled();
  });

  it("celular: folha 'Conciliar fatura'", () => {
    setup({ isMobile: true });
    expect(screen.getByRole("dialog", { name: "Conciliar fatura" })).toBeInTheDocument();
  });
});
