// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { clearRequestMemory } from "../../../cards/model/hooks/requestKey.js";
import { installHttp, ok, fail } from "../../../cards/model/hooks/__tests__/httpDouble.js";
import { useUndoNotice } from "../../../cards/model/hooks/useUndoNotice.js";
import { useMoveInstallment } from "../../../cards/model/hooks/useMoveInstallment.js";
import { MoveInstallmentDialog, mergePreviews } from "../MoveInstallmentDialog.jsx";

const money = (amount, currency = "BRL") => ({ amount: Number(amount).toFixed(2), currency });
const CARD = { id: 12, description: "Principal", brand: "Visa", last4: "4821", currency: "BRL", account_id: "acc-1", closing_day: 30, due_day: 7 };
const ROW = {
  id: 11, description: "Notebook Dell", series_id: "ser-1", invoice: { year: 2026, month: 11 },
  installment_info: [{ installment_number: 3, total_installments: 10, due_date: "2026-12-07", amount: money(489.9), purchase_date: "2026-09-05" }],
};
const TODAY = "2026-11-27";

// Estado do "servidor": a parcela 3 mora na fatura de novembro; a mutação real move o valor entre as faturas.
function server() {
  const state = { nov: 1638.25, dez: 1201.17, parcelaEm: "nov", moves: [] };
  const historyRow = (month, status, total, extra = {}) => ({ year: 2026, month, month_name: "x", total_amount: money(total), status, due_date: `2026-${String(month + 1).padStart(2, "0")}-07`, is_overdue: false, items_count: 3, invoice_id: 70 + month, ...extra });
  return {
    state,
    routes: [
      { match: /\/invoices\/current$/, reply: () => ok(null) },
      { match: /\/invoices\/history$/, reply: () => ok({ card_id: 12, card_name: "Principal", monthly_data: [
        ...(state.midPaid
          ? [historyRow(10, "open", 1164.3, { due_date: "2026-11-07" }), historyRow(11, "paid", state.nov, { paid_date: "2026-12-07", paid_account_id: "acc-1", due_date: "2026-12-07" })]
          : [historyRow(10, "paid", 1164.3, { paid_date: "2026-11-07", paid_account_id: "acc-1", reconciled: true, due_date: "2026-11-07" }), historyRow(11, "open", state.nov, { due_date: "2026-12-07" })]),
      ] }) },
      { match: /future-commitments$/, reply: () => ok({
        monthly_breakdown: [],
        by_invoice: [
          { invoice: { year: 2026, month: 11 }, status: "open", projected_total: money(state.nov), installments: state.parcelaEm === "nov" ? [{ transaction_id: 11, series_id: "ser-1", amount: money(489.9), installment_number: 3, total_installments: 10, due_date: "2026-12-07" }] : [] },
          { invoice: { year: 2026, month: 12 }, status: "forecast", posted_amount: money(764.07), expected_monthly_amount: money(237.1), projected_total: money(state.dez), installments: [...(state.parcelaEm === "dez" ? [{ transaction_id: 11, series_id: "ser-1", amount: money(489.9), installment_number: 3, total_installments: 10, due_date: "2027-01-07" }] : []), { transaction_id: 24, series_id: "ser-1", amount: money(489.9), installment_number: 4, total_installments: 10, due_date: "2027-01-07" }] },
          { invoice: { year: 2027, month: 1 }, status: "forecast", projected_total: money(900), installments: [{ transaction_id: 25, series_id: "ser-1", amount: money(489.9), installment_number: 5, total_installments: 10, due_date: "2027-01-07" }] },
          { invoice: { year: 2027, month: 2 }, status: "forecast", projected_total: money(900), installments: [{ transaction_id: 26, series_id: "ser-1", amount: money(489.9), installment_number: 6, total_installments: 10, due_date: "2027-02-07" }] },
          { invoice: { year: 2027, month: 3 }, status: "forecast", projected_total: money(900), installments: [{ transaction_id: 27, series_id: "ser-1", amount: money(489.9), installment_number: 7, total_installments: 10, due_date: "2027-03-07" }] },
          { invoice: { year: 2027, month: 4 }, status: "forecast", projected_total: money(900), installments: [{ transaction_id: 28, series_id: "ser-1", amount: money(489.9), installment_number: 8, total_installments: 10, due_date: "2027-04-07" }] },
          { invoice: { year: 2027, month: 5 }, status: "forecast", projected_total: money(900), installments: [{ transaction_id: 29, series_id: "ser-1", amount: money(489.9), installment_number: 9, total_installments: 10, due_date: "2027-05-07" }] },
          { invoice: { year: 2027, month: 6 }, status: "forecast", projected_total: money(900), installments: [{ transaction_id: 30, series_id: "ser-1", amount: money(489.9), installment_number: 10, total_installments: 10, due_date: "2027-06-07" }] },
          { invoice: { year: 2027, month: 7 }, status: "forecast", projected_total: money(900), installments: [] },
        ],
        remaining_balance: { complete: true, series: [] },
      }) },
      { method: "PATCH", match: /move-invoice$/, reply: (call) => {
        const to = call.data.target_month === 12 ? "dez" : "nov";
        if (to !== state.parcelaEm) {
          const v = 489.9;
          state[state.parcelaEm] = +(state[state.parcelaEm] - v).toFixed(2);
          state[to] = +(state[to] + v).toFixed(2);
          state.parcelaEm = to;
        }
        state.moves.push(call.data);
        return ok({ transaction_id: 11, moved: 1 });
      } },
    ],
  };
}
let http;
beforeEach(() => clearRequestMemory());
afterEach(() => { cleanup(); http?.uninstall(); });

function Harness({ isMobile = false, onClose = () => {}, rows = [ROW], card = CARD, reload = [], reloadAccounts = [] }) {
  const notices = useUndoNotice();
  const move = useMoveInstallment({ organizationId: "o1", card, notices, reload, reloadAccounts });
  return <>
    <MoveInstallmentDialog card={card} rows={rows} organizationId="o1" isMobile={isMobile} today={TODAY} move={move} onClose={onClose} />
    <output data-testid="notice">{notices.notice?.text ?? ""}</output>
    <button type="button" onClick={() => notices.undo()}>desfazer-aviso</button>
  </>;
}
let srv;
async function open(props = {}) {
  srv = props.srv ?? server();
  http = installHttp(srv.routes);
  render(<Harness {...props} />);
  await screen.findByRole("combobox", { name: "Para a fatura" });
  await waitFor(() => expect(within(screen.getByRole("combobox", { name: "Para a fatura" })).getAllByRole("option").length).toBeGreaterThan(1));
}
const pick = async (value) => userEvent.setup().selectOptions(screen.getByRole("combobox", { name: "Para a fatura" }), value);

describe("MoveInstallmentDialog: textos e destinos (JN.19, D-7)", () => {
  it("título, contexto e as duas opções de escopo", async () => {
    await open();
    expect(screen.getByRole("dialog", { name: "Mover Notebook Dell para outra fatura" })).toBeInTheDocument();
    expect(screen.getByText("Parcela 3/10 · R$ 489,90 · hoje na fatura de novembro")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Só esta parcela/ })).toBeChecked();
    expect(screen.getByText("As outras ficam onde estão.")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Esta e as próximas/ })).not.toBeChecked();
  });

  it("destinos em 2 grupos: não pagas da mais antiga até a aberta + 3 seguintes; depois 'Faturas anteriores (pagas)'", async () => {
    await open();
    const select = screen.getByRole("combobox", { name: "Para a fatura" });
    const groups = [...select.querySelectorAll("optgroup")].map((g) => [g.label, [...g.querySelectorAll("option")].map((o) => o.textContent)]);
    expect(groups).toEqual([
      ["", ["Novembro · vence 07/12", "Dezembro · vence 07/01", "Janeiro/27 · vence 07/02", "Fevereiro/27 · vence 07/03"]],
      ["Faturas anteriores (pagas)", ["Outubro · paga em 07/11"]],
    ]);
  });

  it("destino igual à origem: botão 'Mover parcela' desabilitado", async () => {
    await open();
    await pick("2026-11");
    expect(screen.getByRole("button", { name: "Mover parcela" })).toBeDisabled();
  });
});

// "Esta e as próximas" (parcelas 3 a 10): cada uma anda uma fatura; só a primeira (sai de novembro) e a última (entra em julho) mudam o total, as do meio ficam fora.
const FOLLOWING_ROWS = ["Novembro · R$ 1.638,25 → R$ 1.148,35", "Julho · R$ 900,00 → R$ 1.389,90"];

describe("MoveInstallmentDialog: prévia (N36) e Desfazer", () => {
  it("só esta, de novembro para dezembro: 1.638,25 → 1.148,35 e 1.201,17 → 1.691,07, e é o que a API devolve depois de mover", async () => {
    await open();
    await pick("2026-12");
    const rows = screen.getAllByTestId("move-preview-row").map((r) => r.textContent);
    expect(rows).toEqual(["Novembro · R$ 1.638,25 → R$ 1.148,35", "Dezembro · R$ 1.201,17 → R$ 1.691,07"]);
    await userEvent.setup().click(screen.getByRole("button", { name: "Mover parcela" }));
    await waitFor(() => expect(srv.state.parcelaEm).toBe("dez"));
    expect(srv.state.moves).toEqual([{ target_year: 2026, target_month: 12, scope: "single" }]);
    expect([srv.state.nov, srv.state.dez]).toEqual([1148.35, 1691.07]);
    expect(await screen.findByText("Parcela 3 do Notebook Dell movida para dezembro")).toBeInTheDocument();
  });

  it("Desfazer move de volta com o MESMO escopo e devolve os dois totais", async () => {
    await open();
    await pick("2026-12");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Mover parcela" }));
    await waitFor(() => expect(srv.state.parcelaEm).toBe("dez"));
    await user.click(screen.getByRole("button", { name: "desfazer-aviso" }));
    await waitFor(() => expect(srv.state.parcelaEm).toBe("nov"));
    expect(srv.state.moves[1]).toEqual({ target_year: 2026, target_month: 11, scope: "single" });
    expect([srv.state.nov, srv.state.dez]).toEqual([1638.25, 1201.17]);
  });

  it("'Esta e as próximas' manda scope=following e explica a última parcela com o mês novo", async () => {
    await open();
    const user = userEvent.setup();
    await user.click(screen.getByRole("radio", { name: /Esta e as próximas/ }));
    await pick("2026-12");
    expect(screen.getByText(/a última passa para a de/)).toBeInTheDocument();
    expect(screen.getAllByTestId("move-preview-row").map((r) => r.textContent)).toEqual(FOLLOWING_ROWS);
    await user.click(screen.getByRole("button", { name: "Mover parcela" }));
    await waitFor(() => expect(srv.state.moves).toHaveLength(1));
    expect(srv.state.moves[0].scope).toBe("following");
  });

  it("erro do servidor: a janela fica aberta com a mensagem e nada é recarregado", async () => {
    const s = server();
    s.routes.find((r) => r.method === "PATCH").reply = () => fail(500);
    const onClose = vi.fn();
    const reload = vi.fn();
    await open({ srv: s, onClose, reload: [reload] });
    await pick("2026-12");
    await userEvent.setup().click(screen.getByRole("button", { name: "Mover parcela" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível mover a parcela.");
    expect(onClose).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("MoveInstallmentDialog: fatura paga (N36a)", () => {
  it("mover da fatura paga de outubro: mostra os efeitos antes de confirmar", async () => {
    const s = server();
    const row = { ...ROW, invoice: { year: 2026, month: 10 }, installment_info: [{ ...ROW.installment_info[0], installment_number: 2 }] };
    await open({ srv: s, rows: [row] });
    await pick("2026-11");
    expect(screen.getByText("A fatura de outubro (paga) passa a somar R$ 674,40.")).toBeInTheDocument();
    expect(screen.getByText(/O saldo da conta .*muda \+R\$ 489,90 desde 07\/11\./)).toBeInTheDocument();
    expect(screen.getByText("A fatura de outubro foi conciliada com a do banco e deixa de bater.")).toBeInTheDocument();
  });
});

describe("MoveInstallmentDialog: saldo das contas (BE-7)", () => {
  const paidRow = { ...ROW, invoice: { year: 2026, month: 10 }, installment_info: [{ ...ROW.installment_info[0], installment_number: 2 }] };
  const go = async () => { const user = userEvent.setup(); await user.click(screen.getByRole("button", { name: "Mover parcela" })); await waitFor(() => expect(screen.getByTestId("notice").textContent).not.toBe("")); return user; };

  it("mover DE fatura paga recarrega o saldo das contas, e o Desfazer também", async () => {
    const reloadAccounts = vi.fn();
    await open({ rows: [paidRow], reloadAccounts: [reloadAccounts] });
    await pick("2026-11");
    const user = await go();
    expect(reloadAccounts).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "desfazer-aviso" }));
    await waitFor(() => expect(reloadAccounts).toHaveBeenCalledTimes(2));
  });

  it("mover PARA fatura paga também recarrega o saldo das contas", async () => {
    const reloadAccounts = vi.fn();
    await open({ reloadAccounts: [reloadAccounts] });
    await pick("2026-10");
    await go();
    expect(reloadAccounts).toHaveBeenCalledTimes(1);
  });

  it("'Esta e as próximas' com uma paga no MEIO (origem e destino abertos) conta como fatura paga", async () => {
    const reloadAccounts = vi.fn();
    const srv = server(); srv.state.midPaid = true;
    await open({ srv, rows: [{ ...paidRow }], reloadAccounts: [reloadAccounts] });
    await userEvent.setup().click(screen.getByRole("radio", { name: /Esta e as próximas/ }));
    await pick("2026-12");
    await go();
    expect(reloadAccounts).toHaveBeenCalledTimes(1);
  });

  it("entre faturas não pagas o saldo das contas não é recarregado", async () => {
    const reloadAccounts = vi.fn();
    await open({ reloadAccounts: [reloadAccounts] });
    await pick("2026-12");
    await go();
    expect(reloadAccounts).not.toHaveBeenCalled();
  });
});

describe("MoveInstallmentDialog: casos de borda", () => {
  it("lote: título com a contagem e à vista ignorada", async () => {
    const cash = { id: 99, description: "Café", installment_info: [] };
    await open({ rows: [ROW, { ...ROW, id: 12, description: "Notebook Dell" }, cash] });
    expect(screen.getByRole("dialog", { name: "Mover 2 parcelas para outra fatura" })).toBeInTheDocument();
  });

  it("sem parcela parcelada: só a frase, sem botão de mover (e não quebra sem cartão)", async () => {
    http = installHttp([]);
    render(<MoveInstallmentDialog rows={[]} onClose={() => {}} />);
    expect(screen.getByText(/Só parcelas de compras parceladas podem mudar de fatura/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mover parcela" })).toBeNull();
  });

  it("celular: folha 'Mover parcela' com botão de 48", async () => {
    await open({ isMobile: true });
    expect(screen.getByRole("dialog", { name: "Mover Notebook Dell para outra fatura" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mover parcela" })).toHaveStyle({ height: "48px" });
  });
});

describe("MoveInstallmentDialog: erro ao calcular a prévia (A4, T156)", () => {
  it("future-commitments falhou: 'Não foi possível calcular a prévia.', 'Tentar de novo' refaz e 'Mover parcela' fica desabilitado", async () => {
    const s = server();
    let fail500 = true;
    const route = s.routes.find((r) => /future-commitments/.test(String(r.match)));
    const good = route.reply;
    route.reply = () => (fail500 ? fail(500) : good());
    http = installHttp(s.routes); srv = s;
    render(<Harness />);
    expect(await screen.findByText("Não foi possível calcular a prévia.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mover parcela" })).toBeDisabled();
    fail500 = false;
    await userEvent.setup().click(screen.getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(screen.queryByText("Não foi possível calcular a prévia.")).toBeNull());
    await waitFor(() => expect(within(screen.getByRole("combobox", { name: "Para a fatura" })).getAllByRole("option").length).toBeGreaterThan(1));
  });
});

describe("MoveInstallmentDialog: lote (A2)", () => {
  const ROW2 = { ...ROW, id: 12, description: "Geladeira", installment_info: [{ ...ROW.installment_info[0], installment_number: 4 }] };
  it("move todas as parcelas escolhidas, UM aviso e o Desfazer devolve as duas", async () => {
    const s = server();
    await open({ srv: s, rows: [ROW, ROW2] });
    await pick("2026-12");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Mover parcela" }));
    await waitFor(() => expect(s.state.moves).toHaveLength(2));
    expect(await screen.findByText("2 parcelas movidas para dezembro")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "desfazer-aviso" }));
    await waitFor(() => expect(s.state.moves).toHaveLength(4));
    expect(s.state.moves.slice(2).map((m) => m.target_month)).toEqual([11, 11]);
  });

  it("falha na 2ª: 'Não foi possível mover a parcela.', janela aberta e Desfazer da 1ª", async () => {
    const s = server();
    let n = 0;
    const patch = s.routes.find((r) => r.method === "PATCH"); const good = patch.reply;
    patch.reply = (call) => (++n === 2 ? fail(500) : good(call));
    await open({ srv: s, rows: [ROW, ROW2] });
    await pick("2026-12");
    await userEvent.setup().click(screen.getByRole("button", { name: "Mover parcela" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível mover a parcela.");
    expect(screen.getByTestId("notice")).toHaveTextContent("Parcela 3 do Notebook Dell movida para dezembro");
  });

  it("'Esta e as próximas' com duas parcelas da MESMA compra: só a menor vai (a outra já anda junto); outra compra segue", async () => {
    const s = server();
    const OTHER = { ...ROW, id: 13, series_id: "ser-9", description: "Sofá", installment_info: [{ ...ROW.installment_info[0], installment_number: 2 }] };
    await open({ srv: s, rows: [ROW2, ROW, OTHER] });
    const user = userEvent.setup();
    await user.click(screen.getByRole("radio", { name: /Esta e as próximas/ }));
    await pick("2026-12");
    await user.click(screen.getByRole("button", { name: "Mover parcela" }));
    await waitFor(() => expect(s.state.moves).toHaveLength(2));
    const calls = http.calls.filter((c) => /move-invoice$/.test(c.path)).map((c) => Number(c.path.match(/installments\/(\d+)/)[1]));
    expect(calls).toEqual([11, 13]);
    expect(await screen.findByText("2 parcelas movidas para dezembro")).toBeInTheDocument();
  });
});

describe("MoveInstallmentDialog: lote, prévia somada (N36a) e sem linhas vazias", () => {
  const paidRow = { ...ROW, invoice: { year: 2026, month: 10 }, installment_info: [{ ...ROW.installment_info[0], installment_number: 2 }] };
  const paidRow2 = { ...paidRow, id: 14, series_id: "ser-9", description: "Sofá" };

  it("duas parcelas saindo da MESMA fatura paga: o efeito soma as duas (184,50 e +R$ 979,80), não só a primeira", async () => {
    await open({ rows: [paidRow, paidRow2] });
    await pick("2026-11");
    const lines = screen.getAllByText(/passa a somar|muda/).map((e) => e.textContent);
    expect(lines.join("|")).toContain("A fatura de outubro (paga) passa a somar R$ 184,50.");
    expect(lines.join("|")).toMatch(/O saldo da conta .*muda \+R\$ 979,80 desde 07\/11\./);
  });

  it("parcela de valor zero: sem linhas, o título 'Como ficam as faturas' some e o botão segue habilitado", async () => {
    const zero = { ...ROW, id: 16, series_id: "ser-0", installment_info: [{ ...ROW.installment_info[0], amount: money(0) }] };
    await open({ rows: [zero] });
    await pick("2026-12");
    expect(screen.queryAllByTestId("move-preview-row")).toHaveLength(0);
    expect(screen.queryByText("Como ficam as faturas")).toBeNull();
    expect(screen.getByRole("button", { name: "Mover parcela" })).toBeEnabled();
  });

  it("mergePreviews soma por fatura e só depois tira as de variação 0", () => {
    const r = (key, deltaCents, beforeCents = 1000) => ({ key, invoice: { year: 2026, month: Number(key.slice(5)) }, deltaCents, beforeCents, afterCents: beforeCents + deltaCents, status: "open" });
    const { rows, deltas } = mergePreviews([{ rows: [r("2026-11", -4899), r("2026-12", 4899)] }, { rows: [r("2026-12", -4899), r("2027-01", 4899)] }]);
    expect(rows.map((x) => [x.key, x.deltaCents])).toEqual([["2026-11", -4899], ["2027-01", 4899]]);
    expect(deltas).toEqual({ "2026-11": -4899, "2026-12": 0, "2027-01": 4899 });
  });

  it("lote com uma parcela já no destino: a prévia segue (só quem anda), não desabilita", async () => {
    await open({ rows: [ROW, { ...ROW, id: 15, series_id: "ser-8", description: "Cama", invoice: { year: 2026, month: 12 }, installment_info: [{ ...ROW.installment_info[0], installment_number: 4 }] }] });
    await pick("2026-12");
    expect(screen.getAllByTestId("move-preview-row").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Mover parcela" })).toBeEnabled();
  });
});


describe("MoveInstallmentDialog: compra à vista (BUG-12)", () => {
  // A compra à vista nasce com 1 "parcela" (1/1) ou sem `installment_info`: nenhuma das duas é parcelada.
  const CASH = (info) => ({ id: 99, description: "Compra para mover", series_id: "ser-cash", value: money(250), invoice: { year: 2026, month: 11 }, installment_info: info });
  const ONE = [{ installment_number: 1, total_installments: 1, due_date: "2026-12-07", amount: money(250), purchase_date: "2026-11-12" }];

  it.each([["com 1/1", ONE], ["sem installment_info", null]])("%s: abre a janela de mover, sem 'parcela' nem escopo, e move para dezembro", async (_name, info) => {
    await open({ rows: [CASH(info)] });
    expect(screen.queryByText(/Só parcelas de compras parceladas/)).toBeNull();
    expect(screen.getByRole("dialog", { name: "Mover Compra para mover para outra fatura" })).toBeInTheDocument();
    expect(screen.getByText("R$ 250,00 · hoje na fatura de novembro")).toBeInTheDocument();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByText(/parcela/i)).toBeNull();
    await pick("2026-12");
    expect(screen.getAllByTestId("move-preview-row").map((r) => r.textContent)).toEqual(["Novembro · R$ 1.638,25 → R$ 1.388,25", "Dezembro · R$ 1.201,17 → R$ 1.451,17"]);
    await userEvent.setup().click(screen.getByRole("button", { name: "Mover compra" }));
    await waitFor(() => expect(srv.state.moves).toEqual([{ target_year: 2026, target_month: 12, scope: "single" }]));
    expect(await screen.findByText("Compra para mover movida para dezembro")).toBeInTheDocument();
  });

  it("falha do servidor: 'Não foi possível mover a compra.'", async () => {
    srv = server();
    const routes = [{ method: "PATCH", match: /move-invoice$/, reply: () => fail(500) }, ...srv.routes];
    await open({ rows: [CASH(null)], srv: { ...srv, routes } });
    await pick("2026-12");
    await userEvent.setup().click(screen.getByRole("button", { name: "Mover compra" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível mover a compra.");
  });

  it("à vista sem series_id: não move (a API devolveria 404), só a frase", async () => {
    http = installHttp([]);
    render(<MoveInstallmentDialog card={CARD} rows={[{ ...CASH(null), series_id: null }]} organizationId="o1" today={TODAY} onClose={() => {}} />);
    expect(screen.getByText(/Só parcelas de compras parceladas podem mudar de fatura/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mover compra" })).toBeNull();
  });

  it("em lote (várias linhas) a à vista continua ignorada, como na produção", async () => {
    await open({ rows: [ROW, CASH(null)] });
    expect(screen.getByRole("dialog", { name: "Mover Notebook Dell para outra fatura" })).toBeInTheDocument();
  });
});

describe("MoveInstallmentDialog: data de pagamento vinda do histórico (BUG-07)", () => {
  // O histórico traz `paid_date` (ISO ou null); nenhuma fatura avulsa é lida para isso.
  const noDates = (srv) => { const inner = srv.routes.find((r) => /history/.test(String(r.match))); return { ...srv, routes: [{ match: /\/invoices\/history$/, reply: async (call) => { const out = await inner.reply(call); return ok({ ...out.data, monthly_data: out.data.monthly_data.map((r) => ({ ...r, paid_date: null })) }); } }, ...srv.routes] }; };
  const singleInvoiceGets = () => http.calls.filter((c) => c.method === "GET" && /\/invoices\/\d+\/\d+$/.test(c.path));

  it("o destino pago mostra 'paga em dd/mm' e o efeito no saldo 'desde dd/mm'; nenhum GET de fatura avulsa", async () => {
    const row = { ...ROW, invoice: { year: 2026, month: 10 }, installment_info: [{ ...ROW.installment_info[0], installment_number: 2 }] };
    await open({ rows: [row] });
    expect(within(screen.getByRole("combobox", { name: "Para a fatura" })).getByRole("option", { name: "Outubro · paga em 07/11" })).toBeInTheDocument();
    await pick("2026-11");
    expect(await screen.findByText(/O saldo da conta .*muda \+R\$ 489,90 desde 07\/11\./)).toBeInTheDocument();
    expect(singleInvoiceGets()).toEqual([]);
  });

  it("paid_date null: 'paga' sem data, sem '—' e sem 'desde'", async () => {
    const row = { ...ROW, invoice: { year: 2026, month: 10 }, installment_info: [{ ...ROW.installment_info[0], installment_number: 2 }] };
    await open({ srv: noDates(server()), rows: [row] });
    expect(screen.getByRole("option", { name: "Outubro · paga" })).toBeInTheDocument();
    await pick("2026-11");
    expect(await screen.findByText(/O saldo da conta .*muda \+R\$ 489,90\./)).toBeInTheDocument();
    expect(screen.queryByText(/desde|—/)).toBeNull();
    expect(singleInvoiceGets()).toEqual([]);
  });
});

describe("MoveInstallmentDialog: sinal do saldo da conta (N36a, D5)", () => {
  it("parcela da fatura ABERTA entrando na PAGA: o saldo cai (−) e a fatura paga soma a parcela", async () => {
    await open({ rows: [ROW] }); // 3/10 na fatura aberta de novembro; outubro (paga em 07/11) é o destino
    await pick("2026-10");
    expect(await screen.findByText("A fatura de outubro (paga) passa a somar R$ 1.654,20.")).toBeInTheDocument();
    expect(screen.getByText(/O saldo da conta .*muda −R\$ 489,90 desde 07\/11\./)).toBeInTheDocument();
    expect(screen.queryByText(/muda \+R\$/)).toBeNull();
  });

  it("dezembro (aberta) → novembro (paga em 07/12): novembro soma 2.128,15 e o saldo muda −R$ 489,90", async () => {
    const srv = server(); srv.state.midPaid = true; srv.state.parcelaEm = "dez";
    const row = { ...ROW, invoice: { year: 2026, month: 12 } };
    await open({ srv, rows: [row] });
    await pick("2026-11");
    expect(await screen.findByText("A fatura de novembro (paga) passa a somar R$ 2.128,15.")).toBeInTheDocument();
    expect(screen.getByText(/O saldo da conta .*muda −R\$ 489,90 desde 07\/12\./)).toBeInTheDocument();
  });

  it("parcela da fatura PAGA saindo para a aberta: o saldo sobe (+) e a fatura paga perde a parcela", async () => {
    const row = { ...ROW, invoice: { year: 2026, month: 10 }, installment_info: [{ ...ROW.installment_info[0], installment_number: 2 }] };
    await open({ rows: [row] });
    await pick("2026-11");
    expect(await screen.findByText("A fatura de outubro (paga) passa a somar R$ 674,40.")).toBeInTheDocument();
    expect(screen.getByText(/O saldo da conta .*muda \+R\$ 489,90 desde 07\/11\./)).toBeInTheDocument();
  });
});
