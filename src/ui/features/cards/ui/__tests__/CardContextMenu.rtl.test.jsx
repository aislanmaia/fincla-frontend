/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { T } from "../../../../tokens.js";
import { invoiceMenuItems, ledgerMenuItems, commitmentsMenuItems } from "../../model/menus.js";
import { toInvoice } from "../../model/invoiceStatus.js";
import { CardContextMenu } from "../CardContextMenu.jsx";

const CARD = { id: 7, description: "Principal", brand: "Visa", last4: "4821", credit_limit: { amount: "8000.00", currency: "BRL" }, currency: "BRL" };
const NAME = "Principal ••4821";
const TODAY = "2026-11-27";
const closedInvoice = toInvoice({ year: 2026, month: 11, status: "open", closing_date: "2026-11-10", due_date: "2026-12-02", total_amount: "1165.18", items_count: 5 }, "BRL", { today: TODAY });
const SECTIONS = invoiceMenuItems({ invoice: closedInvoice, today: TODAY, role: "owner", lastReconciliation: null });

function Harness({ sections = SECTIONS, isMobile = false, tabLabel = "Faturas", page, from, ...rest }) {
  const anchorRef = React.useRef(null);
  const [open, setOpen] = React.useState(true);
  return (
    <>
      <button ref={anchorRef} type="button" onClick={() => setOpen(true)}>gatilho</button>
      {open ? <CardContextMenu sections={sections} tabLabel={tabLabel} anchorRef={anchorRef} isMobile={isMobile} page={page} from={from}
        card={CARD} onClose={() => { rest.onClose?.(); setOpen(false); }} onSelect={rest.onSelect} onOpenSettings={rest.onOpenSettings} settings={rest.settings} /> : null}
    </>
  );
}
const settings = () => ({ onEdit: vi.fn(), onLimit: vi.fn(), onNotes: vi.fn(), onExport: vi.fn(), onArchive: vi.fn(), onUnarchive: vi.fn() });
const names = (root) => within(root).getAllByRole("menuitem").map((el) => el.textContent.replace(/\s*›$/, ""));

afterEach(() => { cleanup(); document.body.innerHTML = ""; });

describe("CardContextMenu, página 1 (JN.20 / MN.01–MN.03)", () => {
  it("é um menu de 300 chamado 'Mais ações: {aba}' com as seções e os itens na ordem de menus.js", () => {
    render(<Harness />);
    const menu = screen.getByRole("menu", { name: "Mais ações: Faturas" });
    expect(menu).toHaveStyle({ width: "300px" });
    expect(within(menu).getAllByRole("group").map((g) => g.textContent.split("Marcar")[0].slice(0, 30)).length).toBeGreaterThanOrEqual(2);
    expect(names(menu)).toEqual(SECTIONS.flatMap((s) => s.items.map((i) => i.label)));
    expect(screen.getByRole("group", { name: "Fatura de novembro · fechada" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Faturas" })).toBeInTheDocument();
  });

  it("seção sem título (Extrato, Compromissos) não desenha cabeçalho vazio mas separa de 'Ajustes do cartão'", () => {
    render(<Harness sections={ledgerMenuItems({})} tabLabel="Extrato" />);
    const menu = screen.getByRole("menu", { name: "Mais ações: Extrato" });
    expect(names(menu)).toEqual(["Lançar compra", "Selecionar lançamentos", "Exportar lançamentos", "Exibição", "Ajustes do cartão ›".replace(" ›", "")]);
    expect(within(menu).getAllByRole("separator")).toHaveLength(1);
  });

  it("o foco entra no 1º item; ↓/↑ percorrem (dando a volta); Home e End vão às pontas", async () => {
    const user = userEvent.setup();
    render(<Harness sections={commitmentsMenuItems({})} tabLabel="Compromissos" />);
    const items = screen.getAllByRole("menuitem");
    expect(items[0]).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(items[1]).toHaveFocus();
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(items[items.length - 1]).toHaveFocus();
    await user.keyboard("{Home}");
    expect(items[0]).toHaveFocus();
    await user.keyboard("{End}");
    expect(items[items.length - 1]).toHaveFocus();
  });

  it("Enter escolhe o item focado: chama onSelect com ele e fecha", async () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Harness onSelect={onSelect} onClose={onClose} />);
    await user.keyboard("{Enter}"); // 1º item: Marcar como paga
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "mark-paid", label: "Marcar como paga" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Esc fecha e devolve o foco ao gatilho", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Harness onClose={onClose} />);
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "gatilho" })).toHaveFocus();
  });

  it("item de onSelect próprio vence o onSelect do menu", async () => {
    const own = vi.fn();
    const general = vi.fn();
    const sections = [{ title: "x", items: [{ id: "a", label: "A", onSelect: own }] }];
    render(<Harness sections={sections} onSelect={general} />);
    await userEvent.setup().click(screen.getByRole("menuitem", { name: "A" }));
    expect(own).toHaveBeenCalledTimes(1);
    expect(general).not.toHaveBeenCalled();
  });

  it("item de tom 'danger' é T.redDeep; item comum é T.ink", () => {
    render(<Harness sections={[{ title: "x", items: [{ id: "a", label: "Comum" }, { id: "b", label: "Arquivar", tone: "danger" }] }]} />);
    expect(screen.getByRole("menuitem", { name: "Arquivar" })).toHaveStyle({ color: T.redDeep });
    expect(screen.getByRole("menuitem", { name: "Comum" })).toHaveStyle({ color: T.ink });
  });

  it("itens de 44 no computador", () => {
    render(<Harness />);
    expect(screen.getAllByRole("menuitem")[0]).toHaveStyle({ minHeight: "44px" });
  });
});

describe("CardContextMenu, 2ª página no computador (Ajustes do cartão)", () => {
  it("'Ajustes do cartão ›' abre a 2ª página: '‹ Ajustes do cartão' e os 5 itens; '‹' volta à 1ª", async () => {
    const user = userEvent.setup();
    render(<Harness settings={settings()} />);
    await user.click(screen.getByRole("menuitem", { name: "Ajustes do cartão" }));
    const menu = screen.getByRole("menu", { name: `Ajustes do cartão ${NAME}` });
    expect(names(menu)).toEqual(["‹ Ajustes do cartão", "Editar cartão", "Alterar limite", "Anotações do cartão", "Exportar lançamentos do cartão", "Arquivar cartão"]);
    expect(screen.getByRole("menuitem", { name: /‹ Ajustes do cartão/ })).toHaveStyle({ color: T.blue, minHeight: "44px" });
    await user.click(screen.getByRole("menuitem", { name: /‹ Ajustes do cartão/ }));
    expect(screen.getByRole("menu", { name: "Mais ações: Faturas" })).toBeInTheDocument();
  });

  it("o foco vai para o 1º item da página nova (o '‹') e as setas seguem funcionando", async () => {
    const user = userEvent.setup();
    render(<Harness settings={settings()} />);
    await user.click(screen.getByRole("menuitem", { name: "Ajustes do cartão" }));
    expect(screen.getByRole("menuitem", { name: /‹ Ajustes do cartão/ })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: /Editar cartão/ })).toHaveFocus();
  });

  it("escolher 'Alterar limite' chama onLimit e fecha o menu inteiro", async () => {
    const s = settings();
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Harness settings={s} onClose={onClose} />);
    await user.click(screen.getByRole("menuitem", { name: "Ajustes do cartão" }));
    await user.click(screen.getByRole("menuitem", { name: /Alterar limite/ }));
    expect(s.onLimit).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("aberto direto na página 2 pela tela inicial (from='home'): sem '‹'", () => {
    render(<Harness settings={settings()} page={2} from="home" />);
    expect(names(screen.getByRole("menu", { name: `Ajustes do cartão ${NAME}` }))[0]).toBe("Editar cartão");
    expect(screen.queryByText(/‹/)).toBeNull();
  });

  it("cartão arquivado: a página 2 só tem Exportar e Desarquivar", () => {
    render(<Harness settings={{ ...settings(), archived: true }} page={2} from="home" />);
    expect(names(screen.getByRole("menu", { name: `Ajustes do cartão ${NAME}` }))).toEqual(["Exportar lançamentos do cartão", "Desarquivar"]);
  });
});

describe("CardContextMenu no celular (FC.15)", () => {
  it("itens de 44 + 1 de borda superior, texto 15, sem raio, e o véu T.scrim atrás", () => {
    render(<Harness isMobile />);
    const item = screen.getAllByRole("menuitem")[0];
    expect(item).toHaveStyle({ minHeight: "45px", borderTop: `1px solid ${T.grayLight}`, fontSize: "15px" });
    expect(screen.getByTestId("anchored-menu-backdrop")).toHaveStyle({ background: T.scrim });
  });

  it("'Ajustes do cartão ›' no celular não troca de página: pede a folha (onOpenSettings) e fecha o menu", async () => {
    const onOpenSettings = vi.fn();
    const onClose = vi.fn();
    render(<Harness isMobile onOpenSettings={onOpenSettings} onClose={onClose} settings={settings()} />);
    await userEvent.setup().click(screen.getByRole("menuitem", { name: "Ajustes do cartão" }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/‹/)).toBeNull();
  });
});
