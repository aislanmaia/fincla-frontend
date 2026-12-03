// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { updateCreditCard, deleteCreditCard } from "../../../../../api/creditCards";
import apiClient from "../../../../../api/client";
import { clearRequestMemory } from "../../../cards/model/hooks/requestKey.js";
import { installHttp, ok } from "../../../cards/model/hooks/__tests__/httpDouble.js";
import { useCards } from "../../../cards/model/hooks/useCards.js";
import { afterWrite, useUndoNotice } from "../../../cards/model/hooks/useUndoNotice.js";
import { cardTitle } from "../../../cards/model/cardLabels.js";
import { ArchiveCardDialog } from "../ArchiveCardDialog.jsx";
import { ArchivedCardsPanel } from "../ArchivedCardsPanel.jsx";

/**
 * Fluxo com a mutação real no dublê HTTP: arquivar tira o cartão da carteira, dos totais e dos avisos (N39) e o Desfazer devolve tudo.
 * `useCardArchive` (P-F2) ainda não existe: aqui a escrita é injetada, como o host fará (PATCH {archived}, contrato BE-12).
 */
const money = (a) => ({ amount: Number(a).toFixed(2), currency: "BRL" });
const mk = (id, description, last4) => ({ id, description, brand: "Visa", last4, currency: "BRL", account_id: "acc-1", closing_day: 30, due_day: 7, archived_at: null });
function server() {
  const state = { cards: [mk(1, "Principal", "4821"), mk(2, "Loja", "7710"), mk(3, "Travel", "1093")], patches: [], deleted: [] };
  return { state, routes: [
    { match: /^\/credit-cards$/, reply: () => ok(state.cards) },
    { method: "GET", match: /\/credit-cards\/\d+\/counts$/, reply: () => ok({ invoices_count: 14, purchases_count: 212 }) },
    { method: "PATCH", match: /^\/credit-cards\/(\d+)$/, reply: (call) => { const id = Number(call.path.match(/credit-cards\/(\d+)/)[1]); const card = state.cards.find((c) => c.id === id); card.archived_at = call.data.archived ? "2026-12-02T15:00:00Z" : null; state.patches.push({ id, ...call.data }); return ok(card); } },
    { method: "DELETE", match: /^\/credit-cards\/(\d+)$/, reply: (call) => { const id = Number(call.path.match(/credit-cards\/(\d+)/)[1]); state.cards = state.cards.filter((c) => c.id !== id); state.deleted.push(id); return { status: 204, data: null }; } },
    { match: /\/invoices\/current$/, reply: () => ok(null) },
    { match: /\/invoices\/history$/, reply: () => ok({ monthly_data: [{ year: 2026, month: 10, month_name: "x", total_amount: money(900), status: "paid", due_date: "2026-11-07", is_overdue: false, items_count: 3, invoice_id: 9, paid_date: "2026-11-06" }] }) },
  ] };
}
let http; let srv;
beforeEach(() => clearRequestMemory());
afterEach(() => { cleanup(); http?.uninstall(); });

const loadCounts = (card) => async () => (await apiClient.get(`/credit-cards/${card.id}/counts`, { params: { organization_id: "o1" } })).data;

function Screen() {
  const notices = useUndoNotice();
  const cards = useCards({ organizationId: "o1", includeArchived: true });
  const [dialog, setDialog] = useState(null);
  const [panel, setPanel] = useState(false);
  const reload = () => cards.reload();
  const write = async (card, archived) => {
    await updateCreditCard(card.id, { organization_id: "o1", archived });
    afterWrite("o1", [reload]);
  };
  const archive = async (card) => {
    try {
      await write(card, true);
      notices.notify({ id: `archive:${card.id}`, text: `${cardTitle(card)} arquivado`, undo: { run: () => write(card, false) } });
      return { ok: true };
    } catch { return { ok: false }; }
  };
  const unarchive = async (card) => {
    try {
      await write(card, false);
      notices.notify({ id: `unarchive:${card.id}`, text: `${cardTitle(card)} de volta à carteira`, undo: { run: () => write(card, true) } });
      return { ok: true };
    } catch { return { ok: false }; }
  };
  const summary = cards.summary;
  if (!summary) return <p>carregando</p>;
  return <>
    <ul aria-label="carteira">{summary.active.map((c) => <li key={c.id}>{cardTitle(c)}<button type="button" onClick={() => setDialog(c)}>{`arquivar ${c.description}`}</button></li>)}</ul>
    {summary.seeAllLabel ? <span>{summary.seeAllLabel}</span> : null}
    {summary.archivedLabel ? <button type="button" onClick={() => setPanel(true)}>{summary.archivedLabel}</button> : null}
    <output data-testid="notice">{notices.notice?.text ?? ""}</output>
    <button type="button" onClick={() => notices.undo()}>desfazer-aviso</button>
    {dialog ? <ArchiveCardDialog card={dialog} loadCounts={loadCounts(dialog)} onConfirm={() => archive(dialog)} onClose={() => setDialog(null)} /> : null}
    {panel ? <ArchivedCardsPanel organizationId="o1" cards={summary.archived} today="2026-12-02" onUnarchive={unarchive} onOpenCard={() => {}} onClose={() => setPanel(false)} /> : null}
  </>;
}
const wallet = () => within_list();
const within_list = () => [...screen.getByRole("list", { name: "carteira" }).querySelectorAll("li")].map((li) => li.firstChild.textContent);

describe("arquivar e desarquivar com a mutação real (N39, TO.01)", () => {
  it("arquivar tira da carteira e do 'Ver todos (N)', mostra 'Cartões arquivados (1) ›' e o Desfazer devolve tudo", async () => {
    srv = server(); http = installHttp(srv.routes);
    render(<Screen />);
    await screen.findByText("Ver todos os cartões (3)");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "arquivar Travel" }));
    await screen.findByText("14 faturas");
    await user.click(screen.getByRole("button", { name: "Arquivar cartão" }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent("Travel ••1093 arquivado"));
    expect(srv.state.patches).toEqual([{ id: 3, archived: true }]);
    await waitFor(() => expect(wallet()).toEqual(["Principal ••4821", "Loja ••7710"]));
    expect(screen.getByText("Ver todos os cartões (2)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cartões arquivados (1) ›" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "desfazer-aviso" }));
    await waitFor(() => expect(wallet()).toEqual(["Principal ••4821", "Loja ••7710", "Travel ••1093"]));
    expect(srv.state.patches[1]).toEqual({ id: 3, archived: false });
    expect(screen.getByText("Ver todos os cartões (3)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Cartões arquivados/ })).toBeNull();
  });

  it("falha ao arquivar: a carteira não muda e nenhum aviso aparece", async () => {
    srv = server(); http = installHttp([{ method: "PATCH", match: /credit-cards\/\d+$/, reply: () => ({ status: 500, data: {} }) }, ...srv.routes]);
    render(<Screen />);
    await screen.findByText("Ver todos os cartões (3)");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "arquivar Travel" }));
    await user.click(screen.getByRole("button", { name: "Arquivar cartão" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível arquivar o cartão.");
    expect(wallet()).toEqual(["Principal ••4821", "Loja ••7710", "Travel ••1093"]);
    expect(screen.getByTestId("notice")).toHaveTextContent(/^$/);
  });

  it("Desarquivar pela gaveta devolve o cartão com 'de volta à carteira' e o Desfazer arquiva de novo", async () => {
    srv = server(); srv.state.cards[2].archived_at = "2026-11-28T15:00:00Z"; http = installHttp(srv.routes);
    render(<Screen />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Cartões arquivados (1) ›" }));
    expect(await screen.findByText("arquivado em 28/11 · última fatura out/26 · paga")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Desarquivar" }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent("Travel ••1093 de volta à carteira"));
    await waitFor(() => expect(wallet()).toContain("Travel ••1093"));
    await user.click(screen.getByRole("button", { name: "desfazer-aviso" }));
    await waitFor(() => expect(srv.state.cards[2].archived_at).not.toBeNull());
  });
});
