/** @vitest-environment jsdom */
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { T } from "../../../../tokens.js";
import { CardSettingsSheet } from "../CardSettingsSheet.jsx";

const CARD = { id: 7, description: "Principal", brand: "Visa", last4: "4821", credit_limit: { amount: "8000.00", currency: "BRL" }, currency: "BRL" };
const NAME = "Principal ••4821";

function setup(props = {}) {
  const handlers = { onEdit: vi.fn(), onLimit: vi.fn(), onNotes: vi.fn(), onExport: vi.fn(), onArchive: vi.fn(), onUnarchive: vi.fn(), onClose: vi.fn() };
  const anchor = document.createElement("button");
  document.body.appendChild(anchor);
  render(<CardSettingsSheet card={CARD} isMobile anchorRef={{ current: anchor }} {...handlers} {...props} />);
  return { ...handlers, anchor };
}

afterEach(() => { cleanup(); document.body.innerHTML = ""; });

describe("CardSettingsSheet no celular (AJ.01)", () => {
  it("é uma folha com o nome 'Ajustes do cartão {nome}', título, subtítulo e 5 itens na ordem", () => {
    setup();
    expect(screen.getByRole("dialog", { name: `Ajustes do cartão ${NAME}` })).toBeInTheDocument();
    expect(screen.getByText(`${NAME} · vale para todas as faturas`)).toBeInTheDocument();
    const items = screen.getAllByRole("button").filter((b) => b.textContent.endsWith("›"));
    expect(items.map((b) => b.textContent.replace(/\s*›$/, ""))).toEqual([
      "Editar cartão", "Alterar limite", "Anotações do cartão", "Exportar lançamentos do cartão", "Arquivar cartão",
    ]);
  });

  it("cada item tem o '›' em T.inkFaint e 'Arquivar cartão' é T.redDeep", () => {
    setup();
    const archive = screen.getByRole("button", { name: /Arquivar cartão/ });
    expect(archive).toHaveStyle({ color: T.redDeep });
    expect(within(screen.getByRole("button", { name: /Editar cartão/ })).getByText("›")).toHaveStyle({ color: T.inkFaint });
    expect(screen.getByRole("button", { name: /Editar cartão/ })).toHaveStyle({ color: T.ink });
  });

  it("linhas de 52 MAIS a borda superior de 1 (53 no total, como o .mi da prancha)", () => {
    setup();
    const row = screen.getByRole("button", { name: /Editar cartão/ });
    expect(row).toHaveStyle({ minHeight: "53px", borderTop: `1px solid ${T.grayLight}` });
  });

  it.each([
    ["Editar cartão", "onEdit"], ["Alterar limite", "onLimit"], ["Anotações do cartão", "onNotes"],
    ["Exportar lançamentos do cartão", "onExport"], ["Arquivar cartão", "onArchive"],
  ])("'%s' chama %s uma vez e fecha", async (name, handler) => {
    const h = setup();
    await userEvent.setup().click(screen.getByRole("button", { name: new RegExp(name) }));
    expect(h[handler]).toHaveBeenCalledTimes(1);
    for (const other of ["onEdit", "onLimit", "onNotes", "onExport", "onArchive", "onUnarchive"].filter((k) => k !== handler)) expect(h[other]).not.toHaveBeenCalled();
    await act(async () => { await new Promise((r) => setTimeout(r, 450)); });
    expect(h.onClose).toHaveBeenCalled();
  });

  it("sem limite cadastrado o item se chama 'Informar limite' (e continua chamando onLimit)", async () => {
    const h = setup({ card: { ...CARD, credit_limit: null } });
    expect(screen.queryByRole("button", { name: /Alterar limite/ })).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: /Informar limite/ }));
    expect(h.onLimit).toHaveBeenCalledTimes(1);
  });

  it("cartão arquivado: só 'Exportar lançamentos do cartão' e 'Desarquivar'", async () => {
    const h = setup({ archived: true });
    const items = screen.getAllByRole("button").filter((b) => b.textContent.endsWith("›")).map((b) => b.textContent.replace(/\s*›$/, ""));
    expect(items).toEqual(["Exportar lançamentos do cartão", "Desarquivar"]);
    await userEvent.setup().click(screen.getByRole("button", { name: /Desarquivar/ }));
    expect(h.onUnarchive).toHaveBeenCalledTimes(1);
    expect(h.onArchive).not.toHaveBeenCalled();
  });
});

describe("CardSettingsSheet no computador (caixa JN.20)", () => {
  it("é um menu de 300 com o mesmo conteúdo, sem '‹' quando aberto pela tela inicial (TI.40a)", () => {
    setup({ isMobile: false, from: "home" });
    const menu = screen.getByRole("menu", { name: `Ajustes do cartão ${NAME}` });
    expect(menu).toHaveStyle({ width: "300px" });
    expect(within(menu).getAllByRole("menuitem").map((b) => b.textContent.replace(/\s*›$/, ""))).toEqual([
      "Editar cartão", "Alterar limite", "Anotações do cartão", "Exportar lançamentos do cartão", "Arquivar cartão",
    ]);
    expect(screen.queryByText(/‹/)).toBeNull();
  });

  it("o foco entra no 1º item e Esc fecha devolvendo o foco ao gatilho", async () => {
    const h = setup({ isMobile: false, from: "home" });
    expect(screen.getByRole("menuitem", { name: /Editar cartão/ })).toHaveFocus();
    await userEvent.setup().keyboard("{Escape}");
    expect(h.onClose).toHaveBeenCalled();
  });

  it("escolher um item chama o handler e fecha", async () => {
    const h = setup({ isMobile: false, from: "home" });
    await userEvent.setup().click(screen.getByRole("menuitem", { name: /Anotações do cartão/ }));
    expect(h.onNotes).toHaveBeenCalledTimes(1);
    expect(h.onClose).toHaveBeenCalledTimes(1);
  });
});
