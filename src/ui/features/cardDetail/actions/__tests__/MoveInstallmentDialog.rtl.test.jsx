/** @vitest-environment jsdom */
/* Characterization test (FE-F08): pins what the dialog does today. It is green before the move to
   `cardDetail/actions/` and must stay green after it. */
import React from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MoveInstallmentDialog } from "../MoveInstallmentDialog.jsx";

afterEach(cleanup);

const part = (number, total = 10) => [{ installment_number: number, total_installments: total }];
const INSTALLMENT_A = { id: "a", installment_info: part(3) };
const INSTALLMENT_B = { id: "b", installment_info: part(1, 4) };
const CASH = { id: "c", installment_info: [] };
const NOW = new Date(2026, 10, 15); // 15 Nov 2026 (local)

const dialog = (props = {}) => render(
  <MoveInstallmentDialog rows={[INSTALLMENT_A]} invoiceOptions={[]} onSubmit={vi.fn()} onClose={vi.fn()} now={NOW} {...props} />,
);
const optionLabels = () => within(screen.getByLabelText("Fatura de destino")).getAllByRole("option").map((o) => o.textContent);

describe("MoveInstallmentDialog: destination months", () => {
  it("with no history: the clock month and the 11 after it, in order", () => {
    dialog();
    const labels = optionLabels();
    expect(labels[0]).toBe("Escolha…");
    expect(labels.slice(1)).toEqual([
      "novembro 2026", "dezembro 2026", "janeiro 2027", "fevereiro 2027", "março 2027", "abril 2027",
      "maio 2027", "junho 2027", "julho 2027", "agosto 2027", "setembro 2027", "outubro 2027",
    ]);
  });

  it("starts from the backend's current invoice and drops paid or closed invoices of the history, without repeating months", () => {
    dialog({
      currentKey: "2026-12",
      invoiceOptions: [
        { year: 2026, month: 11, status: "open" }, // before the current invoice: out
        { year: 2026, month: 12, status: "paid" }, // paid: not a destination as a known one, but the month is ahead anyway
        { year: 2027, month: 1, status: "closed" },
        { year: 2027, month: 2, status: "open" },
      ],
    });
    const labels = optionLabels().slice(1);
    expect(labels[0]).toBe("dezembro 2026");
    expect(labels).toHaveLength(12);
    expect(new Set(labels).size).toBe(12);
    expect(labels).not.toContain("novembro 2026");
    expect(labels.slice(0, 3)).toEqual(["dezembro 2026", "janeiro 2027", "fevereiro 2027"]);
  });
});

describe("MoveInstallmentDialog: what it moves", () => {
  it("counts only installments and says how many cash items were ignored", () => {
    dialog({ rows: [INSTALLMENT_A, INSTALLMENT_B, CASH] });
    expect(document.body.textContent).toContain("2 parcelas (1 item(ns) à vista foram ignorados).");
  });

  it("singular for one installment; no note when nothing was ignored", () => {
    dialog();
    expect(document.body.textContent).toContain("1 parcela.");
    expect(document.body.textContent).not.toContain("ignorados");
  });

  it("with no installment selected: explains, offers no destination and no Mover button", () => {
    dialog({ rows: [CASH] });
    expect(screen.getByRole("status").textContent).toContain("Nenhum item selecionado é parcelado.");
    expect(screen.queryByLabelText("Fatura de destino")).toBeNull();
    expect(screen.queryByRole("button", { name: "Mover parcela" })).toBeNull();
  });
});

describe("MoveInstallmentDialog: submit and close", () => {
  it("the button waits for a destination, then submits only the installments with the chosen year and month", async () => {
    const onSubmit = vi.fn().mockResolvedValue(null);
    const user = userEvent.setup();
    dialog({ rows: [INSTALLMENT_A, CASH, INSTALLMENT_B], onSubmit });
    const button = screen.getByRole("button", { name: "Mover parcela" });
    expect(button).toBeDisabled();
    await user.selectOptions(screen.getByLabelText("Fatura de destino"), "2027-1");
    expect(button).toBeEnabled();
    await user.click(button);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ rows: [INSTALLMENT_A, INSTALLMENT_B], year: 2027, month: 1 });
  });

  it("shows 'Movendo…' while it waits and the failure text as an alert afterwards", async () => {
    let finish;
    const onSubmit = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
    const user = userEvent.setup();
    dialog({ onSubmit });
    await user.selectOptions(screen.getByLabelText("Fatura de destino"), "2026-12");
    await user.click(screen.getByRole("button", { name: "Mover parcela" }));
    expect(screen.getByRole("button", { name: "Movendo…" })).toBeDisabled();
    finish("Não foi possível mover.");
    expect((await screen.findByRole("alert")).textContent).toBe("Não foi possível mover.");
    expect(screen.getByRole("button", { name: "Mover parcela" })).toBeEnabled();
  });

  it("Cancelar and Escape close it", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    dialog({ onClose });
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(2));
  });

  it("it is a modal dialog titled 'Mover parcela de fatura'", () => {
    dialog();
    expect(screen.getByRole("dialog", { name: "Mover parcela de fatura" })).toHaveAttribute("aria-modal", "true");
  });
});
