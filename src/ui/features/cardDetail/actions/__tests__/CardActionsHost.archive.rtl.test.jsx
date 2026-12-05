// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { clearRequestMemory } from "../../../cards/model/hooks/requestKey.js";
import { fail, hold, installHttp, ok } from "../../../cards/model/hooks/__tests__/httpDouble.js";
import { toInvoice } from "../../../cards/model/invoiceStatus.js";
import { pendingInvoiceOf } from "../ArchiveSurfaces.jsx";
import { CardActionsHost } from "../CardActionsHost.jsx";
import { useCardActions } from "../useCardActions.js";

/**
 * Arquivar cartão e "Cartões arquivados" ligados ao host (FE-T02, TI.101–TI.105): o host lê as contagens, a fatura pendente (histórico do
 * cartão) e a lista de arquivados (`include_archived`); as escritas (`archiveCard`/`unarchiveCard`) vêm injetadas até o `useCardArchive`.
 */
const money = (a) => ({ amount: Number(a).toFixed(2), currency: "BRL" });
const CARD = { id: 5, description: "Travel", brand: "Visa", last4: "1093", currency: "BRL", account_id: "acc-1", closing_day: 30, due_day: 7 };
const OTHER = { id: 6, description: "Loja", brand: "Visa", last4: "7710", currency: "BRL", closing_day: 30, due_day: 7, archived_at: "2026-11-28T15:00:00Z" };
const TODAY = "2026-11-27";
const row = (month, extra = {}) => ({ year: 2026, month, month_name: "x", total_amount: money(500), status: "open", is_overdue: false, items_count: 3, invoice_id: 100 + month, closing_date: `2026-${String(month).padStart(2, "0")}-30`, due_date: `2026-${String(month + 1).padStart(2, "0")}-07`, ...extra });
const PAID = row(9, { status: "paid", paid_date: "2026-10-30" });
const OVERDUE = row(10, { is_overdue: true, days_overdue: 20, total_amount: money(900) });
const CLOSED = row(11, { status: "closed", closing_date: "2026-11-20", due_date: "2026-12-07", total_amount: money(1165.18) });
const OPEN = row(11, { total_amount: money(1165.18) });
const history = (rows) => ({ match: /\/credit-cards\/5\/invoices\/history$/, reply: () => ok({ monthly_data: rows }) });
const counts = { method: "GET", match: /\/credit-cards\/5\/counts$/, reply: () => ok({ invoices_count: 14, purchases_count: 212 }) };
let http;
beforeEach(() => clearRequestMemory());
afterEach(() => { cleanup(); http?.uninstall(); });

function Trigger() {
  const a = useCardActions();
  return <>
    <button type="button" onClick={() => a.openArchiveCard({ card: CARD })}>abrir-arquivar</button>
    <button type="button" onClick={() => a.openArchivedCards()}>abrir-arquivados</button>
    <output data-testid="notice">{a.notices.notice?.text ?? ""}</output>
    <button type="button" onClick={() => a.notices.undo()}>desfazer-aviso</button>
  </>;
}
/** PATCH /credit-cards/{id} do dublê: guarda o corpo; `replies` = respostas em ordem (a última se repete). */
function patch(replies = [ok({})]) {
  const bodies = []; let n = 0;
  return { bodies, route: { method: "PATCH", match: /^\/credit-cards\/\d+$/, reply: (call) => { bodies.push(call.data); return replies[Math.min(n++, replies.length - 1)]; } } };
}
function mount(routes, props = {}) {
  http = installHttp([...routes, { match: /\/invoices\/current$/, reply: () => ok(null) }]); // sem fatura aberta hoje (200 null); o teste da aberta do mês seguinte põe a dele antes
  const host = { onOpenArchivedCard: vi.fn(), reload: [vi.fn()], reloadAlerts: [vi.fn()] };
  render(<CardActionsHost organizationId="o1" today={TODAY} {...host} {...props}><Trigger /></CardActionsHost>);
  return host;
}

describe("pendingInvoiceOf (TI.102)", () => {
  const inv = (raw) => toInvoice(raw, "BRL", { today: TODAY });
  it("vencida vem primeiro (a mais antiga), depois a aberta mais recente; paga, vazia e sem valor não entram", () => {
    const overdue = inv({ ...OVERDUE }); const open = inv({ ...OPEN }); const paid = inv({ ...PAID });
    expect(pendingInvoiceOf([paid, open, overdue], TODAY)).toEqual({ month: 10, totalCents: 90000 });
    expect(pendingInvoiceOf([paid, open], TODAY)).toEqual({ month: 11, totalCents: 116518 });
    // N10: fechada + aberta ao mesmo tempo → a FECHADA (a aberta é a mais recente, mas não é a que vence primeiro).
    const closed = inv({ ...CLOSED }); const dec = inv({ ...row(12, { total_amount: money(300) }), closing_date: "2026-12-20", due_date: "2027-01-07" });
    expect(pendingInvoiceOf([paid, dec, closed], TODAY)).toEqual({ month: 11, totalCents: 116518 });
    expect(pendingInvoiceOf([paid, closed, dec, inv({ ...OVERDUE })], TODAY)).toEqual({ month: 10, totalCents: 90000 });
    // fatura vazia ou sem valor não toma o lugar da que tem valor
    expect(pendingInvoiceOf([inv({ ...CLOSED, total_amount: money(0), items_count: 0 }), dec], TODAY)).toEqual({ month: 12, totalCents: 30000 });
    expect(pendingInvoiceOf([paid, inv({ ...OPEN, items_count: 0, total_amount: money(0) })], TODAY)).toBeNull();
    expect(pendingInvoiceOf([], TODAY)).toBeNull();
    expect(pendingInvoiceOf(null, TODAY)).toBeNull();
  });
});

describe("openArchiveCard (TI.101, TI.102)", () => {
  it("fatura VENCIDA: o host mostra o aviso TI.102 e as contagens reais do servidor", async () => {
    mount([counts, history([PAID, OVERDUE])]);
    await userEvent.setup().click(screen.getByRole("button", { name: "abrir-arquivar" }));
    const dialog = await screen.findByRole("dialog", { name: "Arquivar Travel ••1093?" });
    await within(dialog).findByText("14 faturas");
    expect(await within(dialog).findByText("A fatura de outubro (R$ 900,00) ainda não está paga. Ela continua contando no saldo da conta que paga o cartão.")).toBeInTheDocument();
    expect(http.calls.find((c) => /counts$/.test(c.path)).params).toMatchObject({ organization_id: "o1" });
  });

  it("fatura ABERTA com valor: também avisa; só paga: não avisa", async () => {
    mount([counts, history([PAID, OPEN])]);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "abrir-arquivar" }));
    expect(await screen.findByText(/A fatura de novembro \(R\$ 1\.165,18\) ainda não está paga/)).toBeInTheDocument();
    cleanup(); http.uninstall(); clearRequestMemory();
    mount([counts, history([PAID])]);
    await userEvent.setup().click(screen.getByRole("button", { name: "abrir-arquivar" }));
    await screen.findByText("14 faturas");
    expect(screen.queryByText(/ainda não está paga/)).toBeNull();
  });

  it("fechada + aberta ao mesmo tempo: o aviso nomeia a FECHADA (gabarito TI.102: novembro, R$ 1.165,18)", async () => {
    mount([counts, history([PAID, { ...row(12, { total_amount: money(300) }), closing_date: "2026-12-20", due_date: "2027-01-07" }, CLOSED])]);
    await userEvent.setup().click(screen.getByRole("button", { name: "abrir-arquivar" }));
    expect(await screen.findByText("A fatura de novembro (R$ 1.165,18) ainda não está paga. Ela continua contando no saldo da conta que paga o cartão.")).toBeInTheDocument();
    expect(screen.queryByText(/dezembro/)).toBeNull();
  });

  it("depois do fechamento a aberta é a do mês SEGUINTE e não vem do histórico: o aviso a nomeia (A1)", async () => {
    // Fecha no dia 1, hoje 15/12: dezembro já fechou e foi paga; janeiro (aberta) só existe em `invoices/current`.
    const jan = { month: "2027-01", closing_date: "2027-01-01", due_date: "2027-01-20", status: "open", is_overdue: false, total_amount: money(1234.56), items_count: 4, invoice_id: 301 };
    mount([counts, history([PAID, row(12, { status: "paid", paid_date: "2026-12-10" })]), { match: /\/credit-cards\/5\/invoices\/current$/, reply: () => ok(jan) }], { today: "2026-12-15" });
    await userEvent.setup().click(screen.getByRole("button", { name: "abrir-arquivar" }));
    expect(await screen.findByText("A fatura de janeiro (R$ 1.234,56) ainda não está paga. Ela continua contando no saldo da conta que paga o cartão.")).toBeInTheDocument();
  });

  it("a atual falhou: sem aviso inventado e o botão continua (nunca a lista sem a aberta)", async () => {
    mount([counts, history([PAID]), { match: /invoices\/current$/, reply: () => fail(500) }]);
    await userEvent.setup().click(screen.getByRole("button", { name: "abrir-arquivar" }));
    await screen.findByText("14 faturas");
    expect(screen.queryByText(/ainda não está paga/)).toBeNull();
    expect(screen.getByRole("button", { name: "Arquivar cartão" })).toBeEnabled();
  });

  it("histórico falhou: sem aviso inventado e o botão continua", async () => {
    mount([counts, { match: /invoices\/history$/, reply: () => fail(500) }]);
    await userEvent.setup().click(screen.getByRole("button", { name: "abrir-arquivar" }));
    await screen.findByText("14 faturas");
    expect(screen.queryByText(/ainda não está paga/)).toBeNull();
    expect(screen.getByRole("button", { name: "Arquivar cartão" })).toBeEnabled();
  });

  it("confirmar: escreve, recarrega, avisa '{cartão} arquivado' e o Desfazer desarquiva e recarrega", async () => {
    const p = patch();
    const host = mount([counts, history([PAID]), p.route]);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "abrir-arquivar" }));
    await user.click(await screen.findByRole("button", { name: "Arquivar cartão" }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent("Travel ••1093 arquivado"));
    expect(p.bodies).toEqual([{ organization_id: "o1", archived: true }].map((b) => expect.objectContaining({ archived: true })));
    expect(host.reload[0]).toHaveBeenCalledTimes(1);
    expect(host.reloadAlerts[0]).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog", { name: "Arquivar Travel ••1093?" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(p.bodies).toHaveLength(2));
    expect(p.bodies[1]).toMatchObject({ archived: false });
    expect(host.reload[0]).toHaveBeenCalledTimes(2);
    expect(host.reloadAlerts[0]).toHaveBeenCalledTimes(2);
  });

  it("falha ao arquivar (ou sem escrita injetada): a janela fica aberta com a mensagem e nenhum aviso aparece", async () => {
    const p = patch([fail(500)]);
    const host = mount([counts, history([]), p.route]);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "abrir-arquivar" }));
    await user.click(await screen.findByRole("button", { name: "Arquivar cartão" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível arquivar o cartão.");
    expect(screen.getByTestId("notice")).toHaveTextContent("");
    expect(host.reload[0]).not.toHaveBeenCalled();
    expect(host.reloadAlerts[0]).not.toHaveBeenCalled();
  });

  it("contagens do servidor ausentes ({}): frase sem números e o botão continua", async () => {
    mount([{ ...counts, reply: () => ok({}) }, history([])]);
    await userEvent.setup().click(screen.getByRole("button", { name: "abrir-arquivar" }));
    await waitFor(() => expect(screen.getByTestId("archive-counts").textContent).toBe("As faturas e as compras continuam em Transações e nos relatórios. Dá para desarquivar quando quiser."));
    expect(screen.getByRole("button", { name: "Arquivar cartão" })).toBeEnabled();
  });

  it("contagens falharam (500): frase sem números", async () => {
    mount([{ ...counts, reply: () => fail(500) }, history([])]);
    await userEvent.setup().click(screen.getByRole("button", { name: "abrir-arquivar" }));
    await waitFor(() => expect(screen.getByTestId("archive-counts").textContent).toBe("As faturas e as compras continuam em Transações e nos relatórios. Dá para desarquivar quando quiser."));
  });

  it("o Desfazer que falha vira 'Não foi possível salvar' (nada mudou no servidor: sem nova recarga)", async () => {
    const p = patch([ok({}), fail(500)]);
    const host = mount([counts, history([]), p.route]);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "abrir-arquivar" }));
    await user.click(await screen.findByRole("button", { name: "Arquivar cartão" }));
    await user.click(await screen.findByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent("Não foi possível salvar"));
    expect(host.reload[0]).toHaveBeenCalledTimes(1);
  });
});

describe("openArchivedCards (TI.104, §5)", () => {
  const list = (cards) => ({ method: "GET", match: /^\/credit-cards$/, reply: () => ok(cards) });
  const hist6 = { match: /\/credit-cards\/6\/invoices\/history$/, reply: () => ok({ monthly_data: [] }) };

  it("lê a lista com include_archived=true, mostra só os arquivados e abre o cartão em só leitura", async () => {
    const host = mount([list([{ ...CARD, archived_at: null }, OTHER]), hist6]);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "abrir-arquivados" }));
    expect(await screen.findByRole("dialog", { name: "Cartões arquivados · 1" })).toBeInTheDocument();
    expect(http.calls.find((c) => c.path === "/credit-cards").params).toMatchObject({ organization_id: "o1", include_archived: true });
    expect(screen.getAllByTestId("archived-row")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Faturas" }));
    expect(host.onOpenArchivedCard).toHaveBeenCalledWith({ card: expect.objectContaining({ id: 6 }) });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("carregando: esqueleto de 2 linhas até a lista chegar", async () => {
    const gate = hold();
    mount([{ method: "GET", match: /^\/credit-cards$/, reply: gate.reply }, hist6]);
    await userEvent.setup().click(screen.getByRole("button", { name: "abrir-arquivados" }));
    expect(await screen.findAllByTestId("archived-skeleton-row")).toHaveLength(2);
    gate.release(ok([OTHER]));
    expect(await screen.findByTestId("archived-row")).toBeInTheDocument();
    expect(screen.queryByTestId("archived-skeleton-row")).toBeNull();
  });

  it("falhou: mensagem + 'Tentar de novo' refaz a leitura", async () => {
    let calls = 0;
    mount([{ method: "GET", match: /^\/credit-cards$/, reply: () => (++calls === 1 ? fail(500) : ok([OTHER])) }, hist6]);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "abrir-arquivados" }));
    expect(await screen.findByText("Não foi possível carregar os cartões arquivados.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByTestId("archived-row")).toBeInTheDocument();
  });

  it("Desarquivar: escreve, tira da lista, recarrega, avisa 'de volta à carteira' e o Desfazer arquiva de novo", async () => {
    let cards = [OTHER];
    const p = patch(); const base = p.route.reply;
    p.route.reply = (call) => { cards = []; return base(call); };
    const host = mount([{ method: "GET", match: /^\/credit-cards$/, reply: () => ok(cards) }, hist6, p.route]);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "abrir-arquivados" }));
    await user.click(await screen.findByRole("button", { name: "Desarquivar" }));
    await waitFor(() => expect(screen.queryByTestId("archived-row")).toBeNull());
    expect(p.bodies[0]).toMatchObject({ archived: false });
    expect(host.reload[0]).toHaveBeenCalledTimes(1);
    expect(host.reloadAlerts[0]).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("notice")).toHaveTextContent("Loja de volta à carteira");
    await user.click(screen.getByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(p.bodies[1]).toMatchObject({ archived: true }));
  });

  it("desarquivou o último: a gaveta vazia diz o que houve e o aviso com Desfazer fica ACIMA do véu dela (BUG-10)", async () => {
    let cards = [OTHER];
    const p = patch(); const base = p.route.reply;
    p.route.reply = (call) => { cards = call.data.archived ? [OTHER] : []; return base(call); };
    mount([{ method: "GET", match: /^\/credit-cards$/, reply: () => ok(cards) }, hist6, p.route]);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "abrir-arquivados" }));
    await user.click(await screen.findByRole("button", { name: "Desarquivar" }));
    await waitFor(() => expect(screen.queryByTestId("archived-row")).toBeNull());
    expect(screen.getByRole("dialog", { name: "Cartões arquivados · 0" })).toBeInTheDocument();
    expect(screen.getByText("Nenhum cartão arquivado.")).toBeInTheDocument();
    // O véu da gaveta e o aviso são `position: fixed`: quem tem o maior z-index recebe o clique.
    const veil = screen.getByTestId("side-drawer-backdrop");
    const toast = screen.getAllByText("Loja de volta à carteira").map((el) => el.closest("[role=status]")).find(Boolean);
    expect(toast).not.toBeNull();
    expect(Number(toast.style.zIndex)).toBeGreaterThan(Number(veil.style.zIndex));
    await user.click(within(toast).getByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(p.bodies[1]).toMatchObject({ archived: true }));
    expect(await screen.findByTestId("archived-row")).toBeInTheDocument();
  });

  it("falha ao desarquivar: o cartão continua na lista e não há aviso", async () => {
    mount([list([OTHER]), hist6, patch([fail(500)]).route]);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "abrir-arquivados" }));
    await user.click(await screen.findByRole("button", { name: "Desarquivar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível desarquivar o cartão.");
    expect(screen.getByTestId("archived-row")).toBeInTheDocument();
    expect(screen.getByTestId("notice")).toHaveTextContent("");
  });
});
