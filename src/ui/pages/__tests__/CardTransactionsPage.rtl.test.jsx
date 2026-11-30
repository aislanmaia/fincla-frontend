/** @vitest-environment jsdom */

import React from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

const CARD_ID = "00000000-0000-4000-8000-000000000001";
const ORG_ID = "11111111-1111-4111-8111-111111111111";
const navigate = vi.fn();
let routeSearch = {};
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigate,
  useParams: () => ({ cardId: CARD_ID, year: "2026", month: "10" }),
  useSearch: () => routeSearch,
}));

import { CardTransactionsPage } from "../CardTransactionsPage.jsx";
import { NativeTopShell } from "../../../test/nativeTopShell.jsx";
import { mobileTopConfig } from "../../layouts/mobileRoutes.js";

const money = (amount) => ({ amount, currency: "BRL" });
const item = (id, description, amount, date, category, modality = "cash") => ({
  id, series_id: `series-${id}`, transaction_id: id, transaction_date: date, description,
  amount: money(amount), installment_number: 1, total_installments: 1, modality,
  tags: { categoria: [{ id: category === "Alimentação" ? "food" : "fuel", name: category, color: "#2563EB" }], etiqueta: [{ id: category === "Alimentação" ? "market" : "fuel-tag", name: category === "Alimentação" ? "mercado" : "combustível" }] },
});
const items = [
  item(1, "Mercado", "100.00", "2026-09-28", "Alimentação"),
  { ...item(2, "Posto", "60.00", "2026-10-12", "Transporte"), purchase_info: { purchase_date: "2026-08-03", total_value: money("60.00") } },
  item(3, "Estorno Posto", "20.00", "2026-10-19", "Transporte", "refund"),
];
const detail = {
  month: "2026-10", due_date: "2026-10-10", total_amount: money("140.00"), status: "open",
  closing_date: "2026-10-15", paid_date: null, days_until_due: 6, is_overdue: false,
  previous_month_total: null, month_over_month_change: null, limit_usage_percent: null,
  items_count: 3, items, invoice_id: 410,
  category_breakdown: [
    { category_id: "food", category_name: "Alimentação", category_color: "#2563EB", total: money("100.00"), percentage: 71.4, transaction_count: 1 },
    { category_id: "fuel", category_name: "Transporte", category_color: "#059669", total: money("40.00"), percentage: 28.6, transaction_count: 2 },
  ],
};
const cards = [{ id: 1, public_id: CARD_ID, description: "Azul", brand: "Visa", last4: "7112", currency: "BRL" }];
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());
beforeEach(() => { navigate.mockReset(); localStorage.clear(); routeSearch = {}; });
afterEach(() => { server.resetHandlers(); cleanup(); vi.useRealTimers(); });

function serve({ invoice = detail, cardList = cards } = {}) {
  const calls = [];
  server.use(
    http.get("*/v1/credit-cards", ({ request }) => {
      calls.push(new URL(request.url).pathname);
      expect(new URL(request.url).searchParams.get("organization_id")).toBe(ORG_ID);
      return HttpResponse.json(cardList);
    }),
    http.get("*/v1/credit-cards/:id/invoices/:year/:month", ({ request, params }) => {
      calls.push(new URL(request.url).pathname);
      expect(params).toMatchObject({ id: "1", year: "2026", month: "10" });
      return HttpResponse.json(invoice);
    }),
  );
  return calls;
}

describe("Lançamentos de um cartão", () => {
  it("abre filtrado por modalidade ao vir do resumo da fatura", async () => {
    routeSearch = { fc_invoice_modality: "refund" };
    const calls = serve();
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    const list = within(await screen.findByRole("region", { name: "Lançamentos da fatura" })).getByRole("list");
    expect(await within(list).findByText("Estorno Posto")).toBeVisible();
    expect(within(list).queryByText("Mercado")).not.toBeInTheDocument();
    expect(calls).toHaveLength(2);
  });

  it("sincroniza a modalidade ao voltar para outra query da mesma rota", async () => {
    routeSearch = { fc_invoice_modality: "refund" };
    const calls = serve();
    const view = render(<CardTransactionsPage organizationId={ORG_ID} />);
    const list = within(await screen.findByRole("region", { name: "Lançamentos da fatura" })).getByRole("list");
    expect(within(list).getByText("Estorno Posto")).toBeVisible();
    routeSearch = { fc_invoice_modality: "installment" };
    view.rerender(<CardTransactionsPage organizationId={ORG_ID} />);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Filtrar modalidade" })).toHaveValue("installment"));
    routeSearch = { fc_invoice_modality: "refund" };
    view.rerender(<CardTransactionsPage organizationId={ORG_ID} />);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Filtrar modalidade" })).toHaveValue("refund"));
    expect(calls).toHaveLength(2);
  });

  it("usa o public_id na rota, carrega duas chamadas e mantém o resumo da fatura inteira ao filtrar", async () => {
    const calls = serve();
    const user = userEvent.setup();
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByRole("heading", { name: "Lançamentos da fatura" })).toBeInTheDocument();
    expect((await screen.findAllByText("R$ 140,00")).length).toBeGreaterThan(0);
    expect(calls).toHaveLength(2);
    expect(calls[1]).toBe("/v1/credit-cards/1/invoices/2026/10");
    const list = within(screen.getByRole("region", { name: "Lançamentos da fatura" })).getByRole("list");
    expect(within(list).getByRole("listitem", { name: /Posto, compra de R\$.*60,00 em 12\/10\/2026/ })).toBeInTheDocument();
    expect(within(list).queryByRole("button", { name: /Posto/ })).not.toBeInTheDocument();
    expect(within(list).queryByText("A pagar")).not.toBeInTheDocument();
    expect(within(list).queryByRole("button", { name: /Editar|Excluir|Pagar/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Categoria: Todas/ }));
    await user.click(screen.getByRole("button", { name: "Alimentação" }));
    expect(within(screen.getByRole("region", { name: "Lançamentos da fatura" })).getByText("Mercado")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Lançamentos da fatura" })).queryByText("Posto")).not.toBeInTheDocument();
    expect(screen.getByText("Exibindo 1 de 3 lançamentos. Os filtros não alteram o resumo da fatura.")).toBeInTheDocument();
    expect(screen.getAllByText("R$ 140,00").length).toBeGreaterThan(0);
    expect(calls).toHaveLength(2);
  });

  it("oferece densidade e agrupamento compartilhados com Transações no mobile", async () => {
    serve();
    const user = userEvent.setup();
    render(<CardTransactionsPage organizationId={ORG_ID} isMobile />);
    await screen.findByText("Mercado");
    await user.selectOptions(screen.getByRole("combobox", { name: "Densidade da lista" }), "compacto");
    await user.click(screen.getByRole("checkbox", { name: "Agrupar por data" }));
    expect(screen.getByText("28 de setembro de 2026")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Semana de 28\/09: R\$\s*100,00/ })).toBeInTheDocument();
    expect(screen.getByText("Mercado").closest(".fincla-row")).toHaveStyle({ minHeight: "48px" });
    const mobileList = within(screen.getByRole("region", { name: "Lançamentos da fatura" })).getByRole("list");
    expect(within(mobileList).getByRole("listitem", { name: /Mercado, compra de R\$.*100,00/ })).not.toHaveAttribute("tabindex");
    expect(within(mobileList).queryByRole("button")).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("fincla:transactions:list-prefs"))).toMatchObject({ density: "compacto", grouped: true });
  });

  it("usa a altura confortável da lista de Transações no desktop", async () => {
    serve();
    const user = userEvent.setup();
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    await screen.findByText("Mercado");
    await user.selectOptions(screen.getByRole("combobox", { name: "Densidade da lista" }), "confortavel");
    expect(screen.getByText("Mercado").closest(".fincla-row")).toHaveStyle({ height: "56px" });
    expect(within(screen.getByRole("region", { name: "Lançamentos da fatura" })).getAllByRole("listitem")).toHaveLength(3);
  });

  it("aplica a faceta Período localmente e mantém o total agregado da fatura", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 6, 12));
    const calls = serve();
    const user = userEvent.setup();
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    await screen.findByText("Mercado");
    expect(screen.queryByRole("button", { name: "Limpar todos os filtros" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Período: Todo período/ }));
    await user.click(screen.getByRole("button", { name: "Preset: Este mês" }));
    expect(within(screen.getByRole("region", { name: "Lançamentos da fatura" })).queryByText("Mercado")).not.toBeInTheDocument();
    expect(screen.getByText("Exibindo 2 de 3 lançamentos. Os filtros não alteram o resumo da fatura.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpar todos os filtros" }));
    expect(within(screen.getByRole("region", { name: "Lançamentos da fatura" })).getByText("Mercado")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Limpar todos os filtros" })).not.toBeInTheDocument();
    expect(screen.getAllByText("R$ 140,00").length).toBeGreaterThan(0);
    expect(calls).toHaveLength(2);
  });

  it("aplica a faceta Tags sobre os itens da fatura sem refazer o resumo", async () => {
    const calls = serve();
    const user = userEvent.setup();
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    await screen.findByText("Mercado");
    await user.click(screen.getByRole("button", { name: /Tags:/ }));
    await user.click(screen.getByRole("button", { name: "Tag combustível" }));
    expect(within(screen.getByRole("region", { name: "Lançamentos da fatura" })).queryByText("Mercado")).not.toBeInTheDocument();
    expect(screen.getByText("Exibindo 2 de 3 lançamentos. Os filtros não alteram o resumo da fatura.")).toBeInTheDocument();
    expect(screen.getAllByText("R$ 140,00").length).toBeGreaterThan(0);
    expect(calls).toHaveLength(2);
  });

  it("aplica Valor e modalidade de estorno com o total da fatura estável", async () => {
    const calls = serve();
    const user = userEvent.setup();
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    await screen.findByText("Mercado");
    await user.click(screen.getByRole("button", { name: /Valor: Qualquer/ }));
    await user.type(screen.getByRole("textbox", { name: "Valor mínimo" }), "70");
    expect(screen.getByText("Exibindo 1 de 3 lançamentos. Os filtros não alteram o resumo da fatura.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpar todos os filtros" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Filtrar modalidade" }), "refund");
    expect(within(screen.getByRole("region", { name: "Lançamentos da fatura" })).getByText("Estorno Posto")).toBeInTheDocument();
    expect(screen.getByText("Exibindo 1 de 3 lançamentos. Os filtros não alteram o resumo da fatura.")).toBeInTheDocument();
    expect(screen.getAllByText("R$ 140,00").length).toBeGreaterThan(0);
    expect(calls).toHaveLength(2);
  });

  it("#284: cartão em US$ — a faixa '1,500' é mil e quinhentos, não 1,5", async () => {
    const usd = (amount) => ({ amount, currency: "USD" });
    const invoice = {
      ...detail,
      total_amount: usd("140.00"),
      items: detail.items.map((entry) => ({ ...entry, amount: usd(entry.amount.amount) })),
      category_breakdown: detail.category_breakdown.map((entry) => ({ ...entry, total: usd(entry.total.amount) })),
    };
    serve({ invoice, cardList: [{ ...cards[0], currency: "USD" }] });
    const user = userEvent.setup();
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    await screen.findByText("Mercado");
    await user.click(screen.getByRole("button", { name: /Valor: Qualquer/ }));
    await user.type(screen.getByRole("textbox", { name: "Valor mínimo" }), "1,500");
    // Lido como 1,5 (o defeito), todos os lançamentos passariam; como 1500, nenhum.
    expect(screen.getByText(/Exibindo 0 de 3 lançamentos/)).toBeInTheDocument();
  });

  it("fatura com mais de mil lançamentos usa separador de milhar nas duas contagens (fincla-api#534)", async () => {
    const many = Array.from({ length: 1050 }, (_, i) => item(i + 1, `Compra ${i + 1}`, "1.00", "2026-10-12", "Alimentação"));
    serve({ invoice: { ...detail, items: many, items_count: 1050 } });
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText(/Exibindo 1\.050 de 1\.050 lançamentos/)).toBeInTheDocument();
  });

  it("não consulta fatura de cartão fora da organização", async () => {
    const calls = serve({ cardList: [] });
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText("Cartão não encontrado ou sem acesso.")).toBeInTheDocument();
    expect(calls).toEqual(["/v1/credit-cards"]);
  });

  it("trata 404 do detalhe como falha de carregamento, sem inventar fatura vazia", async () => {
    const calls = serve();
    server.use(http.get("*/v1/credit-cards/:id/invoices/:year/:month", ({ request }) => {
      calls.push(new URL(request.url).pathname);
      return new HttpResponse(null, { status: 404 });
    }));
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText("Não foi possível carregar a fatura.")).toBeInTheDocument();
    expect(screen.queryByText("Esta fatura ainda não tem lançamentos.")).not.toBeInTheDocument();
    expect(calls).toHaveLength(2);
  });

  it("deduplica as requisições durante o replay de efeitos do React", async () => {
    const calls = serve();
    render(<React.StrictMode><CardTransactionsPage organizationId={ORG_ID} /></React.StrictMode>);
    await screen.findByText("Mercado");
    await waitFor(() => expect(calls).toHaveLength(2));
  });

  it("usa a moeda do agregado para cartão em EUR", async () => {
    const euro = (amount) => ({ amount, currency: "EUR" });
    const invoice = {
      ...detail,
      total_amount: euro("140.00"),
      items: detail.items.map((entry) => ({ ...entry, amount: euro(entry.amount.amount) })),
      category_breakdown: detail.category_breakdown.map((entry) => ({ ...entry, total: euro(entry.total.amount) })),
    };
    serve({ invoice, cardList: [{ ...cards[0], currency: "EUR" }] });
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    expect((await screen.findAllByText(/140,00/))[0].textContent).toContain("€");
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();
  });

  it("recupera a moeda do agregado quando cartão não a informa e mostra ausência se ambos faltam", async () => {
    serve({ cardList: [{ ...cards[0], currency: null }] });
    const view = render(<CardTransactionsPage organizationId={ORG_ID} />);
    expect((await screen.findAllByText("R$ 140,00")).length).toBeGreaterThan(0);
    view.unmount();
    server.resetHandlers();
    const unknown = {
      ...detail,
      total_amount: 140,
      items: detail.items.map((entry) => ({ ...entry, amount: Number(entry.amount.amount) })),
      category_breakdown: detail.category_breakdown.map((entry) => ({ ...entry, total: Number(entry.total.amount) })),
    };
    serve({ invoice: unknown, cardList: [{ ...cards[0], currency: null }] });
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText("Moeda da fatura indisponível; os valores não podem ser exibidos com segurança.")).toBeInTheDocument();
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();
  });
});

describe("Lançamentos da fatura — exportar com os filtros da tela (fincla-api#525)", () => {
  const summaryOf = (count) => ({ total_transactions: count, total_income: { amount: "0.00", currency: "BRL" }, total_expenses: { amount: "0.00", currency: "BRL" }, total_refunds: { amount: "20.00", currency: "BRL" }, balance: { amount: "20.00", currency: "BRL" }, unsettled_count: 0, result_by_currency: [] });
  const withExportApi = (count) => {
    const seen = { summaries: [], exports: [] };
    server.use(
      http.get("*/v1/transactions/summary", ({ request }) => { seen.summaries.push(new URL(request.url).searchParams); return HttpResponse.json(summaryOf(count)); }),
      http.get("*/v1/transactions/export", ({ request }) => { seen.exports.push(new URL(request.url).searchParams); return new HttpResponse("x", { headers: { "Content-Type": "text/csv" } }); }),
    );
    return seen;
  };
  const listed = () => within(screen.getByRole("region", { name: "Lançamentos da fatura" })).queryAllByRole("listitem");

  it("leva cartão, fatura e CADA filtro da tela ao resumo e ao arquivo, e o painel conta o que a tela mostra", async () => {
    routeSearch = { fc_invoice_modality: "refund" };
    serve();
    const seen = withExportApi(1);
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    const names = [];
    const spy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function clicked() { names.push(this.download); });
    const user = userEvent.setup();
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    await screen.findByText("Estorno Posto");
    await user.click(screen.getByRole("button", { name: /Categoria: Todas/ }));
    await user.click(screen.getByRole("button", { name: "Transporte" }));
    await user.click(screen.getByRole("button", { name: /Tags:/ }));
    await user.click(screen.getByRole("button", { name: "Tag combustível" }));
    await user.click(screen.getByRole("button", { name: /Valor: Qualquer/ }));
    await user.type(screen.getByRole("textbox", { name: "Valor mínimo" }), "10");
    await user.type(screen.getByRole("textbox", { name: "Buscar transações" }), "posto");
    await waitFor(() => expect(listed()).toHaveLength(1));
    expect(listed()[0]).toHaveTextContent("Estorno Posto");

    const button = screen.getByRole("button", { name: "Exportar" });
    expect(button).not.toHaveTextContent(/CSV/);
    await user.click(button);
    const panel = await screen.findByRole("dialog", { name: "Exportar" });
    // A contagem do painel é a da tela (1 linha), e os totais vêm do resumo do mesmo recorte.
    expect(panel).toHaveTextContent("1 lançamento,");
    await waitFor(() => expect(seen.summaries).toHaveLength(1));
    const summary = seen.summaries[0];
    const expected = {
      // A categoria vai pelo id da fatura (`category_id`), não pelo rótulo "Transporte" (tradução da semente
      // `Transport`), que a API não conhece: com o rótulo, resumo e arquivo voltavam vazios (G3-2-01).
      organization_id: [ORG_ID], credit_card_id: ["1"], invoice_id: ["410"], category: ["fuel"],
      tag_id: ["fuel-tag"], tag_match: ["any"], modality: ["refund"], value_min: ["10"], description: ["posto"],
    };
    for (const [key, values] of Object.entries(expected)) expect(summary.getAll(key), key).toEqual(values);
    expect(summary.get("slice_currency")).toBe("true");
    // Nos dois sentidos: nada além dos filtros da tela (um `type` ou `date_start` velho também quebraria a paridade).
    expect([...new Set(summary.keys())].sort()).toEqual([...Object.keys(expected), "locale", "slice_currency"].sort());

    await user.click(within(panel).getByRole("button", { name: "Exportar PDF" }));
    await waitFor(() => expect(seen.exports).toHaveLength(1));
    const asked = seen.exports[0];
    for (const [key, values] of Object.entries(expected)) expect(asked.getAll(key), key).toEqual(values);
    const fileKeys = ["content", "file_prefix", "filters_text", "format", "locale", "timezone", "title"];
    expect([...new Set(asked.keys())].sort()).toEqual([...Object.keys(expected), ...fileKeys].sort());
    expect(asked.get("file_prefix")).toBe("cartao-azul-fatura-2026-10");
    expect(asked.get("title")).toBe("Lançamentos da fatura · Azul •7112 · Fatura de Out/2026");
    const filtersText = asked.getAll("filters_text");
    expect(filtersText[0]).toBe("Fatura: Out/2026");
    expect(filtersText).toEqual(expect.arrayContaining(["Busca: posto", "Categoria: Transporte", "Tags: #combustível", "Modalidade: Estorno"]));
    expect(filtersText.some((text) => /^Valor/.test(text))).toBe(true);
    await waitFor(() => expect(names).toHaveLength(1));
    expect(names[0]).toMatch(/^cartao-azul-fatura-2026-10-\d{4}-\d{2}-\d{2}\.pdf$/);
    spy.mockRestore();
  });

  it("o período da tela vira date_start/date_end, em datas absolutas no texto dos filtros", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 6, 12));
    serve();
    const seen = withExportApi(2);
    const user = userEvent.setup();
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    await screen.findByText("Mercado");
    await user.click(screen.getByRole("button", { name: /Período: Todo período/ }));
    await user.click(screen.getByRole("button", { name: "Preset: Este mês" }));
    await waitFor(() => expect(listed()).toHaveLength(2));
    await user.click(screen.getByRole("button", { name: "Exportar" }));
    const panel = await screen.findByRole("dialog", { name: "Exportar" });
    await waitFor(() => expect(seen.summaries).toHaveLength(1));
    expect(seen.summaries[0].get("date_start")).toBe("2026-10-01");
    expect(seen.summaries[0].get("date_end")).toBe("2026-10-31");
    expect(panel).toHaveTextContent("Período: 01/10/2026 a 31/10/2026");
  });

  it("sem filtros, só cartão e fatura (nada a mais no pedido)", async () => {
    serve();
    const seen = withExportApi(3);
    const user = userEvent.setup();
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    await screen.findByText("Mercado");
    await user.click(screen.getByRole("button", { name: "Exportar" }));
    await screen.findByRole("dialog", { name: "Exportar" });
    await waitFor(() => expect(seen.summaries).toHaveLength(1));
    const keys = [...new Set([...seen.summaries[0].keys()])].sort();
    expect(keys).toEqual(["credit_card_id", "invoice_id", "locale", "organization_id", "slice_currency"]);
  });

  it("a busca olha só a descrição, como a da API: o nome da categoria não acha nada", async () => {
    serve();
    const user = userEvent.setup();
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    await screen.findByText("Mercado");
    await user.type(screen.getByRole("textbox", { name: "Buscar transações" }), "Transporte");
    await waitFor(() => expect(listed()).toHaveLength(0));
    expect(screen.getByRole("button", { name: "Exportar" })).toBeDisabled();
  });

  it("filtro sem tradução exata (Sem Categoria) não exporta outro recorte: botão parado e o motivo na tela", async () => {
    const loose = { ...item(4, "Sem tag", "5.00", "2026-10-02", "Alimentação"), tags: {} };
    serve({ invoice: { ...detail, items: [...items, loose], items_count: 4, category_breakdown: [...detail.category_breakdown, { category_id: null, category_name: "Sem Categoria", category_color: "#6B7280", total: money("5.00"), percentage: 3, transaction_count: 1 }] } });
    const seen = withExportApi(1);
    const user = userEvent.setup();
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    await screen.findByText("Mercado");
    await user.click(screen.getByRole("button", { name: /Categoria: Todas/ }));
    await user.click(screen.getByRole("button", { name: "Sem Categoria" }));
    await waitFor(() => expect(listed()).toHaveLength(1));
    expect(screen.getByRole("button", { name: "Exportar" })).toBeDisabled();
    expect(screen.getByText(/"Sem Categoria" ainda não pode ser exportado/)).toBeInTheDocument();
    expect(seen.summaries).toHaveLength(0);
  });

  it("fatura sem id no servidor: botão parado com o motivo", async () => {
    serve({ invoice: { ...detail, invoice_id: null } });
    render(<CardTransactionsPage organizationId={ORG_ID} />);
    await screen.findByText("Mercado");
    expect(screen.getByRole("button", { name: "Exportar" })).toBeDisabled();
  });

  it("celular com o topo nativo: sem o 'Voltar para a fatura' da página; o voltar do topo leva à fatura", async () => {
    serve();
    const goTo = vi.fn();
    const user = userEvent.setup();
    render(<NativeTopShell config={mobileTopConfig(`/cards/${CARD_ID}/invoices/2026/10/transactions`)} goTo={goTo}><CardTransactionsPage organizationId={ORG_ID} isMobile /></NativeTopShell>);
    await screen.findByText("Mercado");
    expect(screen.queryByRole("button", { name: /Voltar para a fatura/ })).toBeNull();
    await user.click(within(screen.getByTestId("mobile-top-bar")).getByRole("button", { name: /Fatura/ }));
    expect(navigate).toHaveBeenCalledWith({ to: `/cards/${CARD_ID}/invoices/2026/10` });
    expect(goTo).not.toHaveBeenCalled();
  });
});
