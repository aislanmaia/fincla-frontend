// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { clearRequestMemory } from "../../../cards/model/hooks/requestKey.js";
import { installHttp, ok, fail } from "../../../cards/model/hooks/__tests__/httpDouble.js";
import { useUndoNotice } from "../../../cards/model/hooks/useUndoNotice.js";
import { PurchasePanel } from "../PurchasePanel.jsx";

const money = (amount, currency = "BRL") => ({ amount: Number(amount).toFixed(2), currency });
const CARD = { id: 12, description: "Principal", brand: "Visa", last4: "4821", currency: "BRL", account_id: "acc-1" };
const TX = {
  id: 11, description: "Notebook Dell", value: money(4899), series_id: "ser-1", date: "2026-12-07T00:00:00",
  tags: { categoria: [{ id: "cat-tech", label: "Eletrônicos", name: "Eletrônicos" }] },
  installment_info: [{ installment_number: 3, total_installments: 10, due_date: "2026-12-07", amount: money(489.9), purchase_date: "2026-09-05" }],
};
const CATALOG = { categories: [{ id: "cat-food", label: "Alimentação", details: [], allowed_transaction_types: ["expense"] }, { id: "cat-tech", label: "Eletrônicos", details: [], allowed_transaction_types: ["expense"] }] };
const installments = (extra = {}) => [{ transaction_id: 11, series_id: "ser-1", description: "Notebook Dell", amount: money(489.9), installment_number: 3, total_installments: 10, due_date: "2026-12-07", purchase_date: "2026-09-05", original_total: money(4899), paid_installment_numbers: [1, 2], ...extra }];
const FUTURE = (extra = {}) => ({
  monthly_breakdown: [],
  by_invoice: [
    { invoice: { year: 2026, month: 11 }, status: "open", installments: installments(extra) },
  ],
  remaining_balance: { complete: true, series: [{ series_id: "ser-1", remaining_installments: 8, remaining_amount: money(3919.2), last_due_date: "2027-07-07" }] },
});
const routes = ({ future = FUTURE(), put } = {}) => [
  { match: /^\/tags\/catalog$/, reply: () => ok(CATALOG) },
  { match: /future-commitments/, reply: () => ok(future) },
  { method: "PUT", match: /^\/transactions\/11$/, reply: put ?? (() => ok({ ...TX })) },
];

let http;
beforeEach(() => clearRequestMemory());
afterEach(() => { cleanup(); http?.uninstall(); });

function Harness({ isMobile = false, handlers, reload }) {
  const notices = useUndoNotice();
  return <PurchasePanel card={CARD} transaction={TX} organizationId="o1" isMobile={isMobile} today="2026-11-27" notices={notices} reload={reload ?? []} {...handlers} />;
}
async function open({ isMobile = false, routes: r = routes(), reload } = {}) {
  http = installHttp(r);
  const handlers = { onMove: vi.fn(), onRefund: vi.fn(), onDelete: vi.fn(), onSeeInstallments: vi.fn(), onClose: vi.fn() };
  render(<Harness isMobile={isMobile} handlers={handlers} reload={reload} />);
  await screen.findByText(/faltam 7/);
  return handlers;
}

describe("PurchasePanel: cabeçalho e parcelas (JN.01–JN.08)", () => {
  it("sobretítulo, título e subtítulo com total e parcela", async () => {
    await open();
    expect(screen.getByRole("dialog", { name: "Notebook Dell" })).toBeInTheDocument();
    expect(screen.getByText("Compra parcelada · Principal")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Notebook Dell" })).toBeInTheDocument();
    expect(screen.getByText("R$ 4.899,00 em 10× de R$ 489,90")).toBeInTheDocument();
  });

  it("faixa de parcelas e resumo do gabarito: 3/10 · 2 pagas · faltam 7 (R$ 3.429,30) · última vence jul/27", async () => {
    await open();
    expect(await screen.findByRole("img", { name: "Parcela 3 de 10, 2 pagas" })).toBeInTheDocument();
    expect(screen.getByTestId("purchase-summary")).toHaveTextContent("3/10 · 2 pagas · faltam 7 (R$ 3.429,30) · última vence jul/27");
  });

  it("sem a lista de pagas (desconhecido) a faixa fica neutra e o resumo não afirma quantas estão pagas", async () => {
    await open({ routes: routes({ future: FUTURE({ paid_installment_numbers: undefined }) }) });
    await waitFor(() => expect(screen.getByTestId("purchase-summary")).toHaveTextContent("3/10 · faltam 7 (R$ 3.429,30) · última vence jul/27"));
    expect(screen.getByRole("img", { name: "Parcela 3 de 10" })).toBeInTheDocument();
    expect(screen.getByTestId("purchase-summary")).not.toHaveTextContent("pagas");
  });

  it("sem o saldo restante (completo=false) o valor que falta é '—', nunca zero", async () => {
    await open({ routes: routes({ future: { ...FUTURE(), remaining_balance: { complete: false, series: [] } } }) });
    expect(screen.getByTestId("purchase-summary")).toHaveTextContent("faltam 7 (—)");
  });
});

describe("PurchasePanel: salvar categoria e descrição (JN.09–JN.12, N34)", () => {
  it("categoria atual vem escolhida, com a ajuda das N parcelas; Salvar manda a data da COMPRA e a nova categoria", async () => {
    const reload = vi.fn();
    const { onClose } = await open({ reload: [reload] });
    const select = await screen.findByRole("combobox", { name: "Categoria" });
    await waitFor(() => expect(select).toHaveValue("cat-tech"));
    expect(screen.getByText("Muda as 10 parcelas de uma vez.")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.selectOptions(select, "cat-food");
    const description = screen.getByRole("textbox", { name: "Descrição" });
    await user.clear(description);
    await user.type(description, "Notebook Dell 15");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    const put = http.calls.find((c) => c.method === "PUT");
    expect(put.path).toBe("/transactions/11");
    expect(put.data).toMatchObject({ date: "2026-09-05T12:00:00", description: "Notebook Dell 15", tag_ids: ["cat-food"] });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("descrição vazia não faz pedido e mostra a frase da §6", async () => {
    await open();
    await screen.findByRole("combobox", { name: "Categoria" });
    const user = userEvent.setup();
    await user.clear(screen.getByRole("textbox", { name: "Descrição" }));
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Escreva uma descrição.");
    expect(http.calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("erro do servidor: a gaveta fica aberta com a mensagem", async () => {
    const { onClose } = await open({ routes: routes({ put: () => fail(500) }) });
    await screen.findByRole("combobox", { name: "Categoria" });
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: "Descrição" }), "!");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível salvar a compra.");
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("PurchasePanel: etiquetas de detalhe (A3)", () => {
  const WITH_DETAIL = { ...TX, tags: { categoria: TX.tags.categoria, detalhe: [{ id: "det-1", name: "notebook", parent_category_tag_id: "cat-tech" }, { id: "det-2", name: "trabalho", parent_category_tag_id: "cat-tech" }] } };
  const mountDetail = async (tx) => {
    http = installHttp(routes());
    const notices = { notice: null, notify() {}, leave() {}, undo() {} };
    const onClose = vi.fn();
    render(<PurchasePanel card={CARD} transaction={tx} organizationId="o1" today="2026-11-27" notices={notices} reload={[]} onMove={() => {}} onRefund={() => {}} onDelete={() => {}} onSeeInstallments={() => {}} onClose={onClose} />);
    await screen.findByText(/faltam 7/);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Categoria" })).toHaveValue("cat-tech"));
    return onClose;
  };
  it("trocar a categoria mantém as etiquetas de detalhe (categoria primeiro, como o formulário)", async () => {
    const onClose = await mountDetail(WITH_DETAIL);
    const user = userEvent.setup();
    await user.selectOptions(screen.getByRole("combobox", { name: "Categoria" }), "cat-food");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(http.calls.find((c) => c.method === "PUT").data.tag_ids).toEqual(["cat-food", "det-1", "det-2"]);
  });
  it("só a descrição mudou: nenhuma etiqueta é enviada (o servidor mantém as atuais)", async () => {
    const onClose = await mountDetail(WITH_DETAIL);
    const user = userEvent.setup();
    const d = screen.getByRole("textbox", { name: "Descrição" });
    await user.clear(d); await user.type(d, "Notebook Dell 15");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(http.calls.find((c) => c.method === "PUT").data).not.toHaveProperty("tag_ids");
  });
});

describe("PurchasePanel: carregando e erro (§5, A4)", () => {
  it("1ª visita: o resumo traz '3/10' em negrito e esqueleto no valor e nas pagas; nenhum número inventado", async () => {
    let release;
    http = installHttp([{ match: /^\/tags\/catalog$/, reply: () => ok(CATALOG) }, { match: /future-commitments/, reply: () => new Promise((resolve) => { release = resolve; }) }]);
    const notices = { notice: null, notify() {}, leave() {}, undo() {} };
    render(<PurchasePanel card={CARD} transaction={TX} organizationId="o1" today="2026-11-27" notices={notices} reload={[]} onMove={() => {}} onRefund={() => {}} onDelete={() => {}} onSeeInstallments={() => {}} onClose={() => {}} />);
    const summary = await screen.findByTestId("purchase-summary");
    expect(summary.querySelector("b").textContent).toBe("3/10");
    expect(screen.getAllByTestId("purchase-skeleton").length).toBeGreaterThanOrEqual(2);
    expect(summary.textContent).not.toMatch(/\d+ pagas|R\$|—/);
    release({ status: 200, data: FUTURE() });
    await waitFor(() => expect(screen.queryAllByTestId("purchase-skeleton")).toHaveLength(0));
    expect(summary).toHaveTextContent("2 pagas");
  });

  it("erro: 'Não foi possível abrir o lançamento original.' + 'Tentar de novo' (refaz o pedido) e a edição continua", async () => {
    let bad = true;
    http = installHttp([{ match: /^\/tags\/catalog$/, reply: () => ok(CATALOG) }, { match: /future-commitments/, reply: () => (bad ? { status: 500, data: {} } : ok(FUTURE())) }]);
    const notices = { notice: null, notify() {}, leave() {}, undo() {} };
    render(<PurchasePanel card={CARD} transaction={TX} organizationId="o1" today="2026-11-27" notices={notices} reload={[]} onMove={() => {}} onRefund={() => {}} onDelete={() => {}} onSeeInstallments={() => {}} onClose={() => {}} />);
    expect(await screen.findByText("Não foi possível abrir o lançamento original.")).toBeInTheDocument();
    expect(screen.getByTestId("purchase-summary").textContent).not.toMatch(/pagas|R\$|—/);
    expect(screen.getByRole("button", { name: "Salvar" })).toBeEnabled();
    bad = false;
    await userEvent.setup().click(screen.getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(screen.queryByText("Não foi possível abrir o lançamento original.")).toBeNull());
    await waitFor(() => expect(screen.getByTestId("purchase-summary")).toHaveTextContent("2 pagas"));
  });
});

describe("PurchasePanel: ações da compra (JN.13–JN.16)", () => {
  it("'Ver as 10 parcelas' e as 3 opções nesta ordem, com o texto de apoio", async () => {
    const h = await open();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Ver as 10 parcelas" }));
    expect(h.onSeeInstallments).toHaveBeenCalledWith(TX);
    expect(screen.getByText("A compra está na fatura errada ou foi devolvida?")).toBeInTheDocument();
    const options = screen.getAllByTestId("purchase-option").map((el) => el.textContent);
    expect(options).toEqual([
      "Mover para outra faturaMostra antes como ficam as duas faturas",
      "Lançar estornoDevolução total ou de parte; a fatura mostra o crédito",
      "Excluir a compraApaga as 10 parcelas; dá para desfazer logo depois",
    ]);
    await user.click(screen.getByRole("button", { name: /Mover para outra fatura/ }));
    await user.click(screen.getByRole("button", { name: /Lançar estorno/ }));
    await user.click(screen.getByRole("button", { name: /Excluir a compra/ }));
    expect(h.onMove).toHaveBeenCalledWith(TX);
    expect(h.onRefund).toHaveBeenCalledWith(TX);
    expect(h.onDelete).toHaveBeenCalledWith(TX);
  });

  it("'Excluir a compra' usa o tom destrutivo e Fechar chama onClose", async () => {
    const h = await open();
    expect(within(screen.getByRole("button", { name: /Excluir a compra/ })).getByText("Excluir a compra")).toHaveStyle({ color: "rgb(185, 28, 28)" });
    await userEvent.setup().click(screen.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(h.onClose).toHaveBeenCalledTimes(1)); // a gaveta sai em 200 ms e só então fecha
    // Cabeçalho do padrão de gaveta (SideDrawer): a linha de cima, o nome como título e o valor embaixo; sem "✕" desenhado à mão.
    expect(screen.getAllByRole("button", { name: "Fechar" })).toHaveLength(1);
  });

  it("celular: folha 'Corrigir compra' com opções de 48 e botões de 48", async () => {
    await open({ isMobile: true });
    expect(screen.getByRole("dialog", { name: "Notebook Dell" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Mover para outra fatura/ })).toHaveStyle({ minHeight: "48px" });
    expect(screen.getByRole("button", { name: "Salvar" })).toHaveStyle({ height: "48px" });
  });
});

describe("PurchasePanel: compra à vista (BUG-12)", () => {
  const CASH = (info) => ({ id: 21, description: "Compra para mover", value: money(250), series_id: "ser-cash", date: "2026-11-12T12:00:00", tags: { categoria: [{ id: "cat-food", label: "Alimentação", name: "Alimentação" }] }, installment_info: info });
  const ONE = [{ installment_number: 1, total_installments: 1, due_date: "2026-12-07", amount: money(250), purchase_date: "2026-11-12" }];
  async function openCash(info, { isMobile = false } = {}) {
    http = installHttp(routes());
    const handlers = { onMove: vi.fn(), onRefund: vi.fn(), onDelete: vi.fn(), onSeeInstallments: vi.fn(), onClose: vi.fn() };
    function CashHarness() {
      const notices = useUndoNotice();
      return <PurchasePanel card={CARD} transaction={CASH(info)} organizationId="o1" isMobile={isMobile} today="2026-11-27" notices={notices} reload={[]} {...handlers} />;
    }
    render(<CashHarness />);
    await screen.findByRole("dialog", { name: "Compra para mover" });
    return handlers;
  }

  it.each([["com 1/1", ONE], ["sem installment_info", null]])("%s: chama de compra à vista e não fala de parcelas", async (_name, info) => {
    await openCash(info);
    expect(screen.getByText("Compra à vista · Principal")).toBeInTheDocument();
    expect(screen.getByText("R$ 250,00")).toBeInTheDocument();
    // Cabeçalho padrão da gaveta (SideDrawer panel): linha de cima, nome como título, valor embaixo, tudo dentro do mesmo cabeçalho.
    const header = screen.getByTestId("side-drawer-header");
    expect([...header.querySelectorAll("span,h2")].map((n) => n.textContent)).toEqual(["Compra à vista · Principal", "Compra para mover", "R$ 250,00"]);
    expect(screen.getByTestId("side-drawer").style.borderRadius).toBe("");
    expect(screen.queryByTestId("purchase-summary")).toBeNull();
    expect(screen.queryByText("Parcelas")).toBeNull();
    expect(screen.queryByText(/parcela/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /Ver as/ })).toBeNull();
    expect(screen.getByText("Apaga a compra; dá para desfazer logo depois")).toBeInTheDocument();
  });

  it("Mover, Lançar estorno e Excluir seguem no painel e entregam a compra", async () => {
    const { onMove, onRefund, onDelete } = await openCash(null);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Mover para outra fatura/ }));
    await user.click(screen.getByRole("button", { name: /Lançar estorno/ }));
    await user.click(screen.getByRole("button", { name: /Excluir a compra/ }));
    for (const handler of [onMove, onRefund, onDelete]) expect(handler).toHaveBeenCalledWith(expect.objectContaining({ id: 21 }));
  });

  it("à vista sem series_id: não oferece Mover (a API devolveria 404); estorno e excluir ficam", async () => {
    http = installHttp(routes());
    render(<PurchasePanel card={CARD} transaction={{ ...CASH(null), series_id: null }} organizationId="o1" today="2026-11-27" notices={{ notify() {}, leave() {} }} reload={[]} onMove={vi.fn()} onRefund={vi.fn()} onDelete={vi.fn()} onSeeInstallments={vi.fn()} onClose={vi.fn()} />);
    await screen.findByRole("dialog", { name: "Compra para mover" });
    expect(screen.queryByRole("button", { name: /Mover para outra fatura/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Lançar estorno/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Excluir a compra/ })).toBeInTheDocument();
  });

  it("compra parcelada continua falando de parcelas (não regride)", async () => {
    await open();
    expect(screen.getByText("Compra parcelada · Principal")).toBeInTheDocument();
    expect(screen.getByText("Apaga as 10 parcelas; dá para desfazer logo depois")).toBeInTheDocument();
  });
});
