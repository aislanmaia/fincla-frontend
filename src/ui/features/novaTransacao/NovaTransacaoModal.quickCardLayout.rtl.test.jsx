// @vitest-environment jsdom
/**
 * Layout do mini-form "Novo cartão" do painel lateral: a linha "4 últimos dígitos" + bandeira
 * transbordava o painel (grid 1fr 1fr deixa o mínimo intrínseco do <select>/<input> esticar a coluna).
 * Guarda estrutural: colunas minmax(0, Nfr) e campos com minWidth 0 / 100% / border-box.
 */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../api/creditCards", async () => {
  const actual = await vi.importActual("../../../api/creditCards");
  return { ...actual, listCreditCards: vi.fn(() => Promise.resolve([])) };
});

import { NovaTransacaoModal } from "./NovaTransacaoModal.jsx";

afterEach(cleanup);

describe("NovaTransacaoModal — layout do quick-add de cartão", () => {
  it("últimos dígitos e bandeira cabem na linha (minmax(0,Nfr), minWidth 0, 100%)", async () => {
    const user = userEvent.setup();
    render(
      <NovaTransacaoModal
        open
        onClose={() => {}}
        onSave={() => {}}
        isMobile={false}
        organizationId="11111111-1111-4111-8111-111111111111"
        dataMode="live"
      />,
    );
    await user.click(await screen.findByRole("button", { name: "Crédito" }));
    await user.click(await screen.findByText(/Novo cartão/i));
    const row = screen.getByTestId("quick-card-last4-brand-row");
    expect(row.style.gridTemplateColumns).toBe("minmax(0, 1.4fr) minmax(0, 1fr)");
    for (const el of [screen.getByPlaceholderText("4 últimos dígitos"), row.querySelector("select")]) {
      expect(el.style.minWidth).toBe("0px");
      expect(el.style.width).toBe("100%");
      expect(el.style.boxSizing).toBe("border-box");
    }
  });
});
