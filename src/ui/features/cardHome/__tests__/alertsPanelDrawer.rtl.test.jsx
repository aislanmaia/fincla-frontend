// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AlertsPanel } from "../AlertsPanel.jsx";

afterEach(cleanup);

const limitCheck = {
  id: "limit-check:c1", cardId: "c1", cardName: "Reserva", level: "attention", kind: "limit-check", text: "Limite a conferir",
  detail: "Lançamentos passam R$ 240,00 do limite cadastrado",
  facts: [
    { label: "Limite cadastrado", value: "R$ 1.000,00" },
    { label: "Lançamentos que ocupam o limite", value: "R$ 1.240,00" },
    { label: "Fatura aberta", value: "R$ 640,00", group: "De onde vem o uso" },
    { label: "Parcelas das próximas faturas", value: "R$ 600,00", group: "De onde vem o uso" },
  ],
  actions: ["Editar limite"],
};

function open(onAction = vi.fn()) {
  render(<AlertsPanel alerts={[limitCheck]} month={{ year: 2026, month: 12 }} onAction={onAction} onClose={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: /Reserva · Limite a conferir/ }));
  return onAction;
}

describe("AlertsPanel (computador): detalhe no padrão da gaveta de avisos da Visão Geral", () => {
  it("o nome do aviso e o '‹' ficam no cabeçalho; a etiqueta não estica; um só título", () => {
    open();
    const dialog = screen.getByRole("dialog");
    const header = within(dialog).getByTestId("side-drawer-header");
    expect(within(header).getByRole("heading", { name: "Reserva · Limite a conferir" })).toBeTruthy();
    expect(within(header).getByRole("button", { name: "Avisos" })).toBeTruthy();
    expect(within(dialog).getAllByRole("heading")).toHaveLength(1);
    const tag = within(dialog).getByText("Atenção");
    expect(tag.parentElement.style.alignSelf).toBe("flex-start");
  });

  it("a composição do limite vem em linhas 'rótulo · valor', sem frase espremida", () => {
    open();
    const dialog = screen.getByRole("dialog");
    for (const [label, value] of [["Fatura aberta", "R$ 640,00"], ["Parcelas das próximas faturas", "R$ 600,00"]]) {
      const row = within(dialog).getByText(label).parentElement;
      expect(row.textContent).toBe(`${label}${value}`);
      expect(row.style.justifyContent).toBe("space-between");
    }
    expect(within(dialog).getByText("De onde vem o uso")).toBeTruthy();
    expect(dialog.textContent).not.toContain("Composição");
    expect(dialog.textContent).not.toMatch(/ \+ /);
  });

  it("o botão da ação ocupa a largura toda e chama a ação; '‹' volta para a lista", () => {
    const onAction = open();
    const btn = screen.getByRole("button", { name: "Editar limite" });
    expect(btn.style.width).toBe("100%");
    fireEvent.click(btn);
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: "limit-check:c1" }), "Editar limite");
    fireEvent.click(within(screen.getByTestId("side-drawer-header")).getByRole("button", { name: "Avisos" }));
    expect(screen.getByRole("button", { name: /Reserva · Limite a conferir/ })).toBeTruthy();
  });
});
