// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { clearRequestMemory } from "../../../cards/model/hooks/requestKey.js";
import { installHttp, ok } from "../../../cards/model/hooks/__tests__/httpDouble.js";
import { CardActionsHost } from "../CardActionsHost.jsx";
import { useCardActions } from "../useCardActions.js";

const money = (amount, currency = "BRL") => ({ amount: Number(amount).toFixed(2), currency });
const CARD = { id: 12, description: "Principal", brand: "Visa", last4: "4821", currency: "BRL", account_id: "acc-1", closing_day: 30, due_day: 7 };
const TX = {
  id: 11, description: "Notebook Dell", value: money(4899), series_id: "ser-1", invoice: { year: 2026, month: 11 },
  installment_info: [{ installment_number: 3, total_installments: 10, due_date: "2026-12-07", amount: money(489.9), purchase_date: "2026-09-05" }],
};
const hist = (month, status, total, extra = {}) => ({ year: 2026, month, month_name: "x", total_amount: money(total), status, due_date: `2026-${String(month + 1).padStart(2, "0")}-07`, is_overdue: false, items_count: 3, invoice_id: 70 + month, ...extra });
// O inventário da compra: as 10 parcelas com a fatura REAL de cada uma (GET /transactions do cartão, pela série).
const seriesRow = (n, invoice, o = {}) => ({ id: 100 + n, description: "Notebook Dell", series_id: "ser-1", value: money(4899), invoice, installment_info: [{ installment_number: n, total_installments: 10, due_date: "2026-12-07", amount: money(489.9), purchase_date: "2026-09-05" }], ...o });
const SERIES = Array.from({ length: 10 }, (_, i) => seriesRow(i + 1, { year: 2026, month: 9 + i }));
const inventory = (rows = SERIES) => () => ok({ data: rows, pagination: { total: rows.length, page: 1, limit: 100 } });
const NONE_PAID = [hist(9, "open", 900), hist(10, "open", 1164.3), hist(11, "open", 1638.25)];
const routes = ({ history, series = inventory() } = {}) => [
  { match: /\/invoices\/current$/, reply: () => ok(null) },
  { match: /\/invoices\/history$/, reply: () => ok({ monthly_data: history ?? [hist(9, "paid", 900, { paid_date: "2026-10-07", paid_account_id: "acc-1" }), hist(10, "paid", 1164.3, { paid_date: "2026-11-07", paid_account_id: "acc-1", reconciled: true }), hist(11, "open", 1638.25)] }) },
  { match: /^\/transactions$/, reply: series },
  { match: /^\/accounts$/, reply: () => ok([{ id: "acc-1", name: "Itaú corrente", currency: "BRL", is_active: true, initial_date: "2026-01-01" }]) },
];
let http;
beforeEach(() => clearRequestMemory());
afterEach(() => { cleanup(); http?.uninstall(); });

function Trigger() {
  const actions = useCardActions();
  return <><button type="button" onClick={() => actions.openDeletePurchase({ card: CARD, transaction: TX })}>excluir</button><button type="button" onClick={() => actions.notices.undo()}>desfazer</button><output data-testid="notice">{actions.notices.notice?.text ?? ""}</output></>;
}
function mount({ r = routes(), deleteTransactions = vi.fn(async () => ({ trashIds: [501, 502] })), restore = vi.fn(async () => {}), reload = [] } = {}) {
  http = installHttp(r);
  render(<CardActionsHost organizationId="o1" today="2026-11-27" reload={reload} deleteTransactions={deleteTransactions} restore={restore}><Trigger /></CardActionsHost>);
  return { deleteTransactions, restore };
}

describe("Excluir a compra: sem fatura paga (JN.16, N36a)", () => {
  it("exclui direto, avisa 'Compra parcelada excluída' e o Desfazer restaura da lixeira", async () => {
    const reload = vi.fn();
    const { deleteTransactions, restore } = mount({ r: routes({ history: NONE_PAID }), reload: [reload] });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "excluir" }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent("Compra parcelada excluída"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(deleteTransactions).toHaveBeenCalledTimes(1);
    expect(deleteTransactions).toHaveBeenCalledWith({ ids: [11] });
    expect(reload).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "desfazer" }));
    await waitFor(() => expect(restore).toHaveBeenCalledWith({ trashIds: [501, 502] }));
    expect(reload).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("notice")).toHaveTextContent(/^$/);
  });

  it("falha ao excluir: aviso 'Não foi possível salvar' sem Desfazer e nada recarregado", async () => {
    const reload = vi.fn();
    mount({ r: routes({ history: NONE_PAID }), deleteTransactions: vi.fn(async () => { throw new Error("boom"); }), reload: [reload] });
    await userEvent.setup().click(screen.getByRole("button", { name: "excluir" }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent("Não foi possível salvar"));
    expect(reload).not.toHaveBeenCalled();
  });

  it("sem trashIds (nada foi para a lixeira) o aviso NÃO mostra o Desfazer", async () => {
    mount({ r: routes({ history: NONE_PAID }), deleteTransactions: vi.fn(async () => ({ trashIds: [] })) });
    await userEvent.setup().click(screen.getByRole("button", { name: "excluir" }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent("Compra parcelada excluída"));
    expect(screen.queryByRole("button", { name: "Desfazer" })).toBeNull();
  });

  it("falha que traz trashIds: o aviso diz a falha, oferece o Desfazer dessas, e a tela recarrega", async () => {
    const reload = vi.fn();
    const { restore } = mount({ r: routes({ history: NONE_PAID }), deleteTransactions: vi.fn(async () => { throw Object.assign(new Error("boom"), { trashIds: ["t1"] }); }), reload: [reload] });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "excluir" }));
    await waitFor(() => expect(document.body.textContent).toContain("Não foi possível excluir todos os lançamentos"));
    expect(reload).toHaveBeenCalledTimes(1);
    await user.click(await screen.findByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(restore).toHaveBeenCalledWith({ trashIds: ["t1"] }));
  });

  it("422 com a mensagem do passo (aporte de meta): o aviso mostra a mensagem do servidor, sem Desfazer", async () => {
    const message = "Este lançamento é o aporte de uma meta. Desfaça o aporte na meta antes de excluí-lo.";
    mount({ r: routes({ history: NONE_PAID }), deleteTransactions: vi.fn(async () => { throw Object.assign(new Error("422"), { response: { status: 422, data: { detail: { message } } }, trashIds: [] }); }) });
    await userEvent.setup().click(screen.getByRole("button", { name: "excluir" }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent(message));
    expect(screen.queryByRole("button", { name: "Desfazer" })).toBeNull();
  });

  it("falha ao desfazer: o aviso vira 'Não foi possível salvar'", async () => {
    mount({ r: routes({ history: NONE_PAID }), restore: vi.fn(async () => { throw new Error("boom"); }) });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "excluir" }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent("Compra parcelada excluída"));
    await user.click(screen.getByRole("button", { name: "desfazer" }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent("Não foi possível salvar"));
  });
});

describe("Excluir a compra: com parcela em fatura paga (JN.24, N36a)", () => {
  it("pede confirmação com os efeitos de cada fatura paga e só exclui ao confirmar", async () => {
    const { deleteTransactions } = mount();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "excluir" }));
    expect(await screen.findByRole("dialog", { name: "Excluir Notebook Dell?" })).toBeInTheDocument();
    expect(deleteTransactions).not.toHaveBeenCalled();
    expect(screen.getAllByTestId("paid-effect-line").map((el) => el.textContent)).toEqual([
      "A fatura de setembro (paga) passa a somar R$ 410,10.",
      "O saldo da conta Itaú corrente muda +R$ 489,90 desde 07/10.",
      "A fatura de outubro (paga) passa a somar R$ 674,40.",
      "O saldo da conta Itaú corrente muda +R$ 489,90 desde 07/11.",
      "A fatura de outubro foi conferida com a do banco e deixa de bater.",
    ]);
    await user.click(screen.getByRole("button", { name: "Excluir a compra" }));
    await waitFor(() => expect(deleteTransactions).toHaveBeenCalledWith({ ids: [11] }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent("Compra parcelada excluída"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Cancelar não exclui nada", async () => {
    const { deleteTransactions } = mount();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "excluir" }));
    await user.click(await screen.findByRole("button", { name: "Cancelar" }));
    expect(deleteTransactions).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("sem como saber se há fatura paga (erro ao ler), pergunta antes em vez de apagar", async () => {
    const { deleteTransactions } = mount({ r: [{ match: /./, reply: () => ({ status: 500, data: {} }) }] });
    await userEvent.setup().click(screen.getByRole("button", { name: "excluir" }));
    expect(await screen.findByRole("dialog", { name: "Excluir Notebook Dell?" })).toBeInTheDocument();
    expect(deleteTransactions).not.toHaveBeenCalled();
  });
});

describe("Excluir a compra: situação desconhecida pergunta antes, nunca exclui direto (A1)", () => {
  const asks = async (r) => {
    const { deleteTransactions } = mount({ r });
    await userEvent.setup().click(screen.getByRole("button", { name: "excluir" }));
    expect(await screen.findByRole("dialog", { name: "Excluir Notebook Dell?" })).toBeInTheDocument();
    expect(screen.queryAllByTestId("paid-effect-line")).toHaveLength(0);
    expect(deleteTransactions).not.toHaveBeenCalled();
  };
  it("inventário incompleto (a série não veio inteira): pergunta", async () => asks(routes({ history: NONE_PAID, series: inventory([SERIES[2]]) })));
  it("a leitura do inventário falhou: pergunta", async () => asks(routes({ history: NONE_PAID, series: () => ({ status: 500, data: {} }) })));
  it("parcela de fatura mais antiga que o histórico lido (compra antiga quitada): pergunta", async () => asks(routes({ history: [hist(10, "open", 1164.3), hist(11, "open", 1638.25)] })));
  it("o inventário sem série (linhas sem series_id): pergunta", async () => asks(routes({ history: NONE_PAID, series: inventory(SERIES.map((r) => ({ ...r, series_id: null }))) })));
});

describe("Excluir a compra: usa a fatura REAL de cada parcela (A8)", () => {
  it("parcela 2 movida para dezembro: o efeito vem de setembro (paga) e NÃO de outubro", async () => {
    const rows = SERIES.map((r) => (r.installment_info[0].installment_number === 2 ? { ...r, invoice: { year: 2026, month: 12 } } : r));
    mount({ r: routes({ history: [hist(9, "paid", 900, { paid_date: "2026-10-07", paid_account_id: "acc-1" }), hist(10, "open", 1164.3), hist(11, "open", 1638.25), hist(12, "open", 800)], series: inventory(rows) }) });
    await userEvent.setup().click(screen.getByRole("button", { name: "excluir" }));
    await screen.findByRole("dialog", { name: "Excluir Notebook Dell?" });
    expect(screen.getAllByTestId("paid-effect-line").map((el) => el.textContent).join("|")).toContain("A fatura de setembro (paga) passa a somar R$ 410,10.");
    expect(screen.getAllByTestId("paid-effect-line").map((el) => el.textContent).join("|")).not.toContain("outubro");
  });
});

describe("Excluir uma compra à vista (A6)", () => {
  const AVISTA = { id: 21, description: "Mercado", value: money(120), series_id: null, invoice: { year: 2026, month: 10 }, installment_info: [] };
  function Cash() {
    const a = useCardActions();
    return <><button type="button" onClick={() => a.openDeletePurchase({ card: CARD, transaction: AVISTA })}>excluir-avista</button><output data-testid="notice">{a.notices.notice?.text ?? ""}</output></>;
  }
  const cash = (history) => {
    http = installHttp(routes({ history }));
    const deleteTransactions = vi.fn(async () => ({ trashIds: [9] }));
    render(<CardActionsHost organizationId="o1" today="2026-11-27" reload={[]} deleteTransactions={deleteTransactions} restore={vi.fn()}><Cash /></CardActionsHost>);
    return deleteTransactions;
  };
  it("em fatura não paga: exclui direto, com aviso e Desfazer", async () => {
    const del = cash(NONE_PAID);
    await userEvent.setup().click(screen.getByRole("button", { name: "excluir-avista" }));
    await waitFor(() => expect(del).toHaveBeenCalledWith({ ids: [21] }));
    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent("Lançamento excluído"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("em fatura PAGA: pede confirmação com os efeitos", async () => {
    const del = cash([hist(10, "paid", 1164.3, { paid_date: "2026-11-07", paid_account_id: "acc-1" }), hist(11, "open", 1638.25)]);
    await userEvent.setup().click(screen.getByRole("button", { name: "excluir-avista" }));
    expect(await screen.findByRole("dialog", { name: "Excluir Mercado?" })).toBeInTheDocument();
    expect(screen.getAllByTestId("paid-effect-line")[0]).toHaveTextContent("A fatura de outubro (paga) passa a somar R$ 1.044,30.");
    expect(del).not.toHaveBeenCalled();
  });
  it("fatura fora do histórico lido: pergunta", async () => {
    const del = cash([hist(11, "open", 1638.25)]);
    await userEvent.setup().click(screen.getByRole("button", { name: "excluir-avista" }));
    expect(await screen.findByRole("dialog", { name: "Excluir Mercado?" })).toBeInTheDocument();
    expect(del).not.toHaveBeenCalled();
  });
});

describe("Excluir: a fatura REAL da parcela, não o calendário (revisão r2)", () => {
  const lines = () => screen.getAllByTestId("paid-effect-line").map((el) => el.textContent);
  const ask = async () => { await userEvent.setup().click(screen.getByRole("button", { name: "excluir" })); await screen.findByRole("dialog", { name: "Excluir Notebook Dell?" }); };

  it("parcela 2 movida para dezembro e OUTUBRO paga: só setembro tem efeito (pelo calendário apareceria outubro)", async () => {
    const rows = SERIES.map((r) => (r.installment_info[0].installment_number === 2 ? { ...r, invoice: { year: 2026, month: 12 } } : r));
    mount({ r: routes({ history: [hist(9, "paid", 900, { paid_date: "2026-10-07", paid_account_id: "acc-1" }), hist(10, "paid", 1164.3, { paid_date: "2026-11-07", paid_account_id: "acc-1" }), hist(11, "open", 1638.25), hist(12, "open", 800)], series: inventory(rows) }) });
    await ask();
    expect(lines().join("|")).toContain("setembro");
    expect(lines().join("|")).not.toContain("outubro");
  });

  it("parcela 3 movida PARA outubro (paga): o efeito aparece em outubro (pelo calendário seria novembro, aberta, e não apareceria)", async () => {
    const rows = SERIES.map((r) => (r.installment_info[0].installment_number === 3 ? { ...r, invoice: { year: 2026, month: 10 } } : r));
    mount({ r: routes({ history: [hist(9, "open", 900), hist(10, "paid", 1164.3, { paid_date: "2026-11-07", paid_account_id: "acc-1" }), hist(11, "open", 1638.25), hist(12, "open", 800)], series: inventory(rows) }) });
    await ask();
    expect(lines()[0]).toBe("A fatura de outubro (paga) passa a somar R$ 184,50."); // as parcelas 2 e 3 estão em outubro: 1.164,30 − 2 × 489,90
    expect(lines().join("|")).not.toContain("setembro");
  });
});


describe("Excluir a compra: data de pagamento na forma real da API (BUG-07)", () => {
  // O histórico real NÃO traz `paid_date`: a data vem da fatura avulsa (`invoices/{ano}/{mês}`) das faturas que a compra toca.
  const history = [hist(9, "paid", 900, { paid_account_id: "acc-1" }), hist(10, "paid", 1164.3, { paid_account_id: "acc-1", reconciled: true }), hist(11, "open", 1638.25)];
  const detailRoute = (fn) => ({ method: "GET", match: /\/invoices\/2026\/(\d+)$/, reply: (call) => fn(Number(call.path.split("/").pop())) });

  it("as linhas do saldo trazem 'desde dd/mm' lido da fatura avulsa, só das faturas pagas tocadas", async () => {
    mount({ r: [detailRoute((m) => ok({ month: `2026-${m}`, status: "paid", paid_date: { 9: "2026-10-07", 10: "2026-11-07" }[m] ?? null, total_amount: money(1) })), ...routes({ history })] });
    await userEvent.setup().click(screen.getByRole("button", { name: "excluir" }));
    await screen.findByRole("dialog", { name: "Excluir Notebook Dell?" });
    await waitFor(() => expect(screen.getAllByTestId("paid-effect-line").map((el) => el.textContent)).toContain("O saldo da conta Itaú corrente muda +R$ 489,90 desde 07/11."));
    expect(screen.getAllByTestId("paid-effect-line").map((el) => el.textContent)).toContain("O saldo da conta Itaú corrente muda +R$ 489,90 desde 07/10.");
    const asked = http.calls.filter((c) => /\/invoices\/2026\/\d+$/.test(c.path)).map((c) => c.path.split("/").pop()).sort();
    expect(asked).toEqual(["10", "9"]);
  });

  it("fatura avulsa que falha: a linha do saldo fica sem 'desde' (nada de data inventada) e a janela segue", async () => {
    mount({ r: [detailRoute(() => ({ status: 500, data: {} })), ...routes({ history })] });
    await userEvent.setup().click(screen.getByRole("button", { name: "excluir" }));
    await screen.findByRole("dialog", { name: "Excluir Notebook Dell?" });
    await waitFor(() => expect(http.count(/\/invoices\/2026\/\d+$/)).toBe(2));
    const lines = screen.getAllByTestId("paid-effect-line").map((el) => el.textContent);
    expect(lines).toContain("O saldo da conta Itaú corrente muda +R$ 489,90.");
    expect(lines.join("|")).not.toMatch(/desde|—/);
  });
});
