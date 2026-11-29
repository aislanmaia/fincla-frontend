/** @vitest-environment jsdom */
import React from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

const CARD_ID = "00000000-0000-4000-8000-000000000001";
const ORG_ID = "11111111-1111-4111-8111-111111111111";
const navigate = vi.fn();
const route = vi.hoisted(() => ({ search: {} }));
// Histórico mínimo: o voltar do sistema chega como action BACK, igual ao popstate do @tanstack/history.
const fakeHistory = vi.hoisted(() => {
  const subscribers = new Set();
  const history = { depth: 0, location: { href: "/cards/x/transactions" },
    subscribe: (cb) => { subscribers.add(cb); return () => subscribers.delete(cb); },
    push: () => { history.depth += 1; },
    back: () => { history.depth -= 1; subscribers.forEach((cb) => cb({ action: { type: "BACK" } })); } };
  return history;
});
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigate,
  useRouter: () => ({ history: fakeHistory }),
  useParams: () => ({ cardId: CARD_ID }),
  useSearch: () => route.search,
}));
import { NativeTopShell } from "../../../test/nativeTopShell.jsx";
import { mobileTopConfig } from "../../layouts/mobileRoutes.js";
import { CardAllTransactionsPage } from "../CardAllTransactionsPage.jsx";
import { AVAILABLE_EXPORT_FORMATS, FORMAT_OPTIONS } from "../../features/export/ExportPanel.jsx";
import { todayLocalYmd } from "../../data/transactionsAdapter.js";

const requests = [];
let cardRequests = 0;
const server = setupServer(
  http.get("*/v1/credit-cards", () => {
    cardRequests += 1;
    return HttpResponse.json([{ id: 7, public_id: CARD_ID, description: "Azul", last4: "7112", currency: "BRL" }]);
  }),
  http.get("*/v1/credit-cards/:id/invoices/history", () => HttpResponse.json({ monthly_data: [] })),
  http.get("*/v1/credit-cards/:id/invoices/current", () => HttpResponse.json(null)),
  http.get("*/v1/transactions/summary", () => HttpResponse.json({ total_transactions: 2, breakdown: { by_category: [], by_month: [] } })),
  http.get("*/v1/transactions/facets", () => HttpResponse.json({ total: 2, category: [], type: [], tag: [], payment_method: [], settlement: null, recurring: null, value_bucket: [] })),
  http.get("*/v1/transactions/assistant", () => HttpResponse.json({ scanned: 0, alert_count: 0, items: [] })),
  http.get("*/v1/tags/catalog", () => HttpResponse.json({ categories: [] })),
  http.get("*/v1/tags", () => HttpResponse.json({ tags: [] })),
  http.get("*/v1/transactions", ({ request }) => {
    const url = new URL(request.url);
    requests.push(url);
    const page = Number(url.searchParams.get("page"));
    return HttpResponse.json({
      data: [{ id: page, date: "2026-09-01", description: page === 1 ? "Mercado" : "Farmácia", value: 12, value_currency: "BRL", type: "expense" }],
      pagination: { total: 2, page, limit: 30, pages: 2, has_next: page === 1, has_prev: page > 1 },
    });
  }),
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => { Object.defineProperty(window, "innerWidth", { configurable: true, value: 1440 }); });
afterAll(() => server.close());
afterEach(() => { route.search = {}; cleanup(); server.resetHandlers(); requests.length = 0; cardRequests = 0; navigate.mockReset(); fakeHistory.depth = 0; vi.unstubAllGlobals(); });

describe("CardAllTransactionsPage", () => {
  it("mostra gasto por categoria do recorte completo na moeda recebida da API", async () => {
    server.use(http.get("*/v1/transactions/summary", ({ request }) => {
      const url = new URL(request.url);
      expect(url.searchParams.get("credit_card_id")).toBe("7");
      expect(url.searchParams.get("include_breakdown")).toBe("true");
      return HttpResponse.json({ total_transactions: 45, by_currency: [{ amount: "25.50", currency: "USD" }], breakdown: { by_category: [{ category: "Alimentação", amount: { amount: "25.50", currency: "USD" } }], by_month: [] } });
    }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const summary = await screen.findByRole("region", { name: "Resumo dos lançamentos filtrados" });
    expect(await within(summary).findByText("45 lançamentos")).toBeInTheDocument();
    expect(within(summary).getByText("Total movimentado no recorte")).toBeInTheDocument();
    expect(within(summary).getAllByText(/25,50/)).toHaveLength(2);
    expect(within(summary).queryByText(/R\$\s*25,50/)).not.toBeInTheDocument();
  });

  it.each([[1440, "absolute"], [1700, ""]])("com %ipx o dock de filtros %s a tabela", async (width, position) => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    await userEvent.setup().click(await screen.findByRole("button", { name: /Abrir filtros/ }));
    const dock = screen.getByRole("region", { name: "Filtros" }).parentElement;
    expect(dock.style.position).toBe(position);
  });

  it("chega do Dashboard da fatura já filtrado: fatura, tipo e busca vêm da URL", async () => {
    route.search = { fc_inv: "2026-09", fc_kind: "installment", fc_q: "Mercado" };
    server.use(http.get("*/v1/credit-cards/:id/invoices/history", () => HttpResponse.json({ monthly_data: [{ year: 2026, month: 10, invoice_id: 56, status: "open", total_amount: "20.00", items_count: 2 }, { year: 2026, month: 9, invoice_id: 55, status: "closed", total_amount: "10.00", items_count: 1 }] })));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
    await waitFor(() => expect(requests.at(-1).searchParams.get("invoice_id")).toBe("55"));
    const query = requests.at(-1).searchParams;
    expect(query.get("invoice_id")).toBe("55");
    expect(query.get("commitment_kind")).toBe("installment");
    expect(query.get("description")).toBe("Mercado");
    const chip = await screen.findByTestId("kind-chip");
    expect(chip).toHaveTextContent("Parcelas");
    await userEvent.setup().click(chip);
    await waitFor(() => expect(requests.at(-1).searchParams.get("commitment_kind")).toBeNull());
  });

  it("deep link para fatura inexistente cai na fatura padrão e o tipo do link pode ser removido", async () => {
    route.search = { fc_inv: "2025-01", fc_q: "Mercado", fc_kind: "refund" };
    server.use(http.get("*/v1/credit-cards/:id/invoices/history", () => HttpResponse.json({ monthly_data: [{ year: 2026, month: 10, invoice_id: 56, status: "open", total_amount: "20.00", items_count: 2 }] })));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    await waitFor(() => expect(requests.at(-1)?.searchParams.get("invoice_id")).toBe("56"));
    expect(requests.at(-1).searchParams.get("type")).toBe("refund");
    const user = userEvent.setup();
    expect(requests.at(-1).searchParams.get("description")).toBe("Mercado");
    await user.click(await screen.findByRole("button", { name: "Remover filtro: Estornos" }));
    await waitFor(() => expect(requests.at(-1).searchParams.get("type")).toBeNull());
  });

  it("abre o dock desktop e aplica categoria real na query do cartão", async () => {
    // Id diferente da chave do sistema: a API recebe o id da etiqueta, não `system_key` nem o rótulo.
    server.use(http.get("*/v1/tags/catalog", () => HttpResponse.json({ categories: [{ id: "tag-food-1", label: "Alimentação", system_key: "food", color: "#059669" }] })));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByRole("button", { name: /Abrir filtros/ })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: /Abrir filtros/ }));
    expect(screen.getByRole("region", { name: "Filtros" })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: /Categoria/ }));
    await userEvent.setup().click(screen.getByRole("button", { name: "Alimentação" }));
    await waitFor(() => expect(requests.at(-1).searchParams.get("category")).toBe("tag-food-1"));
    expect(requests.at(-1).searchParams.get("credit_card_id")).toBe("7");
    await userEvent.setup().click(screen.getByRole("button", { name: "Remover filtro Categoria" }));
    await waitFor(() => expect(requests.at(-1).searchParams.has("category")).toBe(false));
  });

  it("categoria personalizada renomeada vai pelo id em lista, resumo e arquivo (e nunca pelo rótulo), com os mesmos filtros", async () => {
    // Criada pela pessoa (sem chave do sistema) e renomeada: o catálogo mostra o nome personalizado, que o filtro
    // `category` da API não conhece. Antes a tela mandava esse rótulo e voltava vazia.
    server.use(http.get("*/v1/tags/catalog", () => HttpResponse.json({ categories: [{ id: "tag-custom-9", label: "Mercado da esquina", system_key: null, color: "#059669" }] })));
    const summaries = [];
    const facets = [];
    const exports = [];
    server.use(
      http.get("*/v1/transactions/summary", ({ request }) => { summaries.push(new URL(request.url).searchParams); return HttpResponse.json({ total_transactions: 2, total_income: null, total_expenses: { amount: "10.00", currency: "BRL" }, total_refunds: { amount: "0.00", currency: "BRL" }, balance: { amount: "-10.00", currency: "BRL" }, unsettled_count: 0, breakdown: { by_category: [], by_month: [] } }); }),
      http.get("*/v1/transactions/facets", ({ request }) => { facets.push(new URL(request.url).searchParams); return HttpResponse.json({ total: 2, category: [], type: [], tag: [], payment_method: [], settlement: null, recurring: null, value_bucket: [] }); }),
      http.get("*/v1/transactions/export", ({ request }) => { exports.push(new URL(request.url).searchParams); return new HttpResponse("x", { headers: { "Content-Type": "text/csv" } }); }),
    );
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /Abrir filtros/ }));
    await user.click(screen.getByRole("button", { name: /Categoria/ }));
    await user.click(screen.getByRole("button", { name: "Mercado da esquina" }));
    await waitFor(() => expect(requests.at(-1).searchParams.getAll("category")).toEqual(["tag-custom-9"]));
    await waitFor(() => expect(summaries.at(-1)?.getAll("category")).toEqual(["tag-custom-9"]));
    // As facetas que levam a categoria (as das outras facetas) levam o id; nenhuma leva o rótulo.
    for (const url of facets) if (url.has("category")) expect(url.getAll("category")).toEqual(["tag-custom-9"]);
    for (const params of [requests.at(-1).searchParams, summaries.at(-1), ...facets]) expect(params.toString()).not.toMatch(/Mercado/);

    await user.click(screen.getByRole("button", { name: /Exportar/ }));
    const dialog = await screen.findByRole("dialog", { name: "Exportar" });
    await within(dialog).findByTestId("export-totals");
    await user.click(within(dialog).getByRole("button", { name: "Exportar PDF" }));
    await waitFor(() => expect(exports).toHaveLength(1));
    // Comparação exata: lista, resumo e arquivo levam os MESMOS filtros (fora paginação, ordem e o que é só do arquivo).
    const filtersOf = (params, skip) => Object.fromEntries([...new Set(params.keys())].filter((key) => !skip.includes(key)).map((key) => [key, params.getAll(key)]));
    const listed = filtersOf(requests.at(-1).searchParams, ["page", "limit", "sort_by", "sort_order"]);
    expect(listed.category).toEqual(["tag-custom-9"]);
    expect(filtersOf(summaries.at(-1), ["include_breakdown", "slice_currency", "locale"])).toEqual(listed);
    expect(filtersOf(exports[0], ["format", "content", "title", "filters_text", "file_prefix", "timezone", "locale"])).toEqual(listed);
    click.mockRestore();
  });

  it("filtra todos os cartões pela faceta Cartão sem reutilizar o id selecionado", async () => {
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText("Mercado")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: /Abrir filtros/ }));
    await userEvent.setup().click(screen.getByRole("button", { name: "Cartão" }));
    await userEvent.setup().click(screen.getByRole("button", { name: "Todos os cartões" }));
    await waitFor(() => expect(requests.at(-1).searchParams.get("payment_method")).toBe("credit_card"));
    expect(requests.at(-1).searchParams.has("credit_card_id")).toBe(false);
    expect(screen.getByRole("region", { name: "Resumo dos lançamentos filtrados" })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: /Ativos 1/ }));
    await userEvent.setup().click(screen.getByRole("button", { name: /Remover filtro Cartão:/ }));
    await waitFor(() => expect(requests.at(-1).searchParams.get("credit_card_id")).toBe("7"));
  });

  it("abre detalhes de uma linha desktop com Enter e devolve o foco ao fechar", async () => {
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const row = await screen.findByRole("button", { name: "Ver detalhes de Mercado" });
    row.focus();
    await userEvent.setup().keyboard("{Enter}");
    const dialog = screen.getByRole("dialog", { name: "Detalhes do lançamento" });
    expect(dialog).toHaveTextContent("Mercado");
    expect(screen.getByRole("button", { name: "Fechar detalhes" })).toHaveFocus();
    await userEvent.setup().keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Detalhes do lançamento" })).not.toBeInTheDocument();
    expect(row).toHaveFocus();
  });

  it("o sheet de filtros do celular segue o desenho de Transações: cartões com valor, Limpar tudo só com filtro, saída animada", async () => {
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Filtros" }));
    const sheet = screen.getByRole("dialog", { name: "Filtros dos lançamentos" });
    expect(within(sheet).getByText("Filtros")).toBeInTheDocument();
    for (const name of [/^Período: /, /^Categoria: Todas/, /^Etiquetas: /, /^Cartão: /, /^Tipo: /, /^Status: /, /^Valor: /]) expect(within(sheet).getByRole("button", { name })).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: /^Cartão: .*7112/ })).toBeInTheDocument();
    expect(within(sheet).queryByRole("button", { name: "Limpar tudo" })).not.toBeInTheDocument();
    await user.click(within(sheet).getByRole("button", { name: /^Cartão: / }));
    await user.click(within(sheet).getByRole("button", { name: /Todos os cartões/ }));
    await user.click(within(sheet).getByRole("button", { name: "← Voltar" }));
    expect(within(sheet).getByRole("button", { name: /^Cartão: Todos os cartões/ })).toBeInTheDocument();
    await user.click(within(sheet).getByRole("button", { name: "Limpar tudo" }));
    expect(within(sheet).queryByRole("button", { name: "Limpar tudo" })).not.toBeInTheDocument();
    await user.click(within(sheet).getByRole("button", { name: /^Ver \d+ lançamentos/ }));
    expect(screen.getByRole("dialog", { name: "Filtros dos lançamentos" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Filtros dos lançamentos" })).not.toBeInTheDocument());
  });

  it("no sheet de filtros o Escape volta da faceta antes de fechar, e o arrasto da alça reduz, cancela sem dispensar e dispensa", async () => {
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Filtros" }));
    const sheet = screen.getByRole("dialog", { name: "Filtros dos lançamentos" });
    await user.click(within(sheet).getByRole("button", { name: /^Categoria:/ }));
    await user.keyboard("{Escape}");
    expect(within(sheet).queryByRole("button", { name: "← Voltar" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Filtros dos lançamentos" })).toBe(sheet);
    const handle = sheet.querySelector('[style*="cursor: grab"]');
    expect(sheet.style.height).toBe("100dvh");
    fireEvent.touchStart(handle, { touches: [{ clientY: 0 }] });
    fireEvent.touchMove(document, { touches: [{ clientY: 100 }] });
    expect(sheet.style.height).toBe("72dvh");
    fireEvent.touchStart(handle, { touches: [{ clientY: 0 }] });
    fireEvent.touchMove(document, { touches: [{ clientY: 20 }] });
    fireEvent.touchCancel(document);
    fireEvent.touchMove(document, { touches: [{ clientY: 600 }] });
    fireEvent.touchEnd(document);
    expect(sheet.style.transform).toBe("translateY(0)");
    expect(screen.getByRole("dialog", { name: "Filtros dos lançamentos" })).toBeInTheDocument();
    fireEvent.touchStart(handle, { touches: [{ clientY: 0 }] });
    fireEvent.touchMove(document, { touches: [{ clientY: 400 }] });
    fireEvent.touchEnd(document);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Filtros dos lançamentos" })).not.toBeInTheDocument());
  });

  it("usa grade de facetas no sheet mobile", async () => {
    server.use(http.get("*/v1/transactions", ({ request }) => {
      requests.push(new URL(request.url));
      return HttpResponse.json({ data: [{ id: 1, date: "2026-09-01", description: "Mercado", value: 12, value_currency: "BRL", type: "expense", status: "confirmed" }], pagination: { total: 2, page: 1, limit: 30, pages: 1, has_next: false, has_prev: false } });
    }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    expect(await screen.findByRole("button", { name: "Filtros" })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Filtros" }));
    const sheet = screen.getByRole("dialog", { name: "Filtros dos lançamentos" });
    expect(sheet.querySelector(".fincla-scroll")).toHaveStyle({ overflowY: "auto" });
    expect(within(sheet).getByRole("button", { name: "Ver 2 lançamentos" })).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: /^Categoria:/ })).toBeInTheDocument();
    await userEvent.setup().click(within(sheet).getByRole("button", { name: /^Categoria:/ }));
    expect(within(sheet).queryByRole("button", { name: "Ver 2 lançamentos" })).not.toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: "Ver 2 transações" })).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: "← Voltar" })).toBeInTheDocument();
    expect(await screen.findByRole("listitem")).toHaveTextContent("Mercado");
    expect(screen.getByRole("listitem")).toHaveTextContent("A pagar");
    expect(within(sheet).getByRole("heading", { name: "Categoria" })).toHaveFocus();
    await userEvent.setup().click(within(sheet).getByRole("button", { name: "← Voltar" }));
    expect(within(sheet).getByRole("button", { name: /^Categoria:/ })).toHaveFocus();
    await userEvent.setup().click(within(sheet).getByRole("button", { name: "Fechar filtros" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Filtros dos lançamentos" })).not.toBeInTheDocument());
    await userEvent.setup().click(screen.getByRole("button", { name: /Mercado/ }));
    expect(screen.getByRole("dialog", { name: "Detalhes do lançamento" })).toHaveTextContent("Mercado");
    await userEvent.setup().keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Detalhes do lançamento" })).not.toBeInTheDocument();
  });

  it("carrega a próxima página automaticamente ao chegar ao fim da lista", async () => {
    let intersect;
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback) { intersect = callback; }
      observe() {}
      disconnect() {}
    });
    server.use(http.get("*/v1/transactions", ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      const page = Number(url.searchParams.get("page"));
      const data = page === 1
        ? Array.from({ length: 30 }, (_, index) => ({ id: index + 1, date: "2026-09-01", description: `Compra ${index + 1}`, value: 12, value_currency: "BRL", type: "expense" }))
        : [{ id: 31, date: "2026-08-01", description: "Compra final", value: 20, value_currency: "BRL", type: "expense" }];
      return HttpResponse.json({ data, pagination: { total: 31, page, limit: 30, pages: 2, has_next: page === 1, has_prev: page > 1 } });
    }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText("Compra 1")).toBeInTheDocument();
    await waitFor(() => expect(intersect).toBeTypeOf("function"));
    await act(async () => intersect([{ isIntersecting: true }]));
    expect(await screen.findByText("Compra final")).toBeInTheDocument();
    expect(requests.map((request) => request.searchParams.get("page"))).toEqual(["1", "2"]);
  });
  it("filtra pelo cartão, pagina sem laço por mês e retorna ao Hub selecionado", async () => {
    server.use(http.get("*/v1/transactions", ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      const page = Number(url.searchParams.get("page"));
      const rows = page === 1
        ? Array.from({ length: 30 }, (_, index) => ({ id: index + 1, date: "2026-09-01", description: index === 0 ? "Mercado" : `Compra ${index}`, value: 12, value_currency: "BRL", type: "expense" }))
        : [{ id: 31, date: "2026-08-01", description: "Farmácia", value: 12, value_currency: "BRL", type: "expense" }];
      return HttpResponse.json({ data: rows, pagination: { total: 31, page, limit: 30, pages: 2, has_next: page === 1, has_prev: page > 1 } });
    }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText("Mercado")).toBeInTheDocument();
    expect(requests).toHaveLength(1);
    expect(requests[0].searchParams.get("credit_card_id")).toBe("7");
    await userEvent.setup().click(screen.getByRole("checkbox", { name: "Selecionar lançamentos carregados" }));
    expect(screen.getByText(/30 selecionados/)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Limpar seleção" }));
    await userEvent.setup().click(screen.getByRole("button", { name: "Carregar mais" }));
    expect(await screen.findByText("Farmácia")).toBeInTheDocument();
    expect(requests).toHaveLength(2);
    expect(cardRequests).toBe(1);
    expect(screen.queryByRole("button", { name: "Carregar mais" })).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Voltar para o cartão" }));
    expect(navigate).toHaveBeenCalledWith({ to: "/cards", search: { view: "new", card: CARD_ID } });
  });

  it("exibe estado vazio sem buscar fatura", async () => {
    server.use(http.get("*/v1/transactions", ({ request }) => {
      requests.push(new URL(request.url));
      return HttpResponse.json({ data: [], pagination: { total: 0, page: 1, limit: 30, pages: 0, has_next: false, has_prev: false } });
    }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    expect(await screen.findByText("Nenhum lançamento corresponde aos filtros.")).toBeInTheDocument();
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(screen.queryByRole("button", { name: "Carregar mais" })).not.toBeInTheDocument();
  });

  it("deduplica a carga inicial no StrictMode", async () => {
    render(<React.StrictMode><CardAllTransactionsPage organizationId={ORG_ID} /></React.StrictMode>);
    expect(await screen.findByText("Mercado")).toBeInTheDocument();
    expect(cardRequests).toBe(1);
    expect(requests).toHaveLength(1);
  });

  it("inclui lançamentos futuros e aplica busca em toda a lista do cartão", async () => {
    server.use(http.get("*/v1/transactions", ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      const searched = url.searchParams.get("description");
      const row = searched
        ? { id: 2, date: "2026-11-02", description: "Farmácia futura", value: 20, value_currency: "BRL", type: "expense" }
        : { id: 1, date: "2026-11-01", description: "Reserva futura", value: 10, value_currency: "BRL", type: "expense" };
      return HttpResponse.json({ data: [row], pagination: { total: 1, page: 1, limit: 30, pages: 1, has_next: false, has_prev: false } });
    }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText("Reserva futura")).toBeInTheDocument();
    expect(requests[0].searchParams.has("date_end")).toBe(false);
    await userEvent.setup().type(screen.getByRole("textbox", { name: "Buscar transações" }), "Farmácia");
    expect(await screen.findByText("Farmácia futura")).toBeInTheDocument();
    expect(screen.queryByText("Reserva futura")).not.toBeInTheDocument();
    expect(requests.at(-1).searchParams.get("description")).toBe("Farmácia");
    expect(requests.at(-1).searchParams.get("credit_card_id")).toBe("7");
    await userEvent.setup().click(screen.getByRole("button", { name: /Densidade da lista: Padrão/i }));
    expect(screen.getByRole("menuitemradio", { name: "Padrão" })).toHaveAttribute("aria-checked", "true");
    await userEvent.setup().click(screen.getByRole("menuitemradio", { name: "Compacto" }));
    expect(screen.getByRole("button", { name: /Densidade da lista: Compacto/i })).toBeInTheDocument();
    expect(screen.queryByRole("menu", { name: "Densidade da lista" })).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: /Densidade da lista: Compacto/i }));
    await userEvent.setup().keyboard("{Escape}");
    expect(screen.queryByRole("menu", { name: "Densidade da lista" })).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: /Agrupamento da lista/i }));
    expect(screen.getByRole("menuitemradio", { name: "Lista contínua" })).toHaveAttribute("aria-checked", "true");
    await userEvent.setup().click(screen.getByRole("menuitemradio", { name: "Agrupar por data" }));
    expect(screen.queryByRole("menu", { name: "Agrupamento da lista" })).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: /Agrupamento da lista/i }));
    expect(screen.getByRole("menuitemradio", { name: "Agrupar por data" })).toHaveAttribute("aria-checked", "true");
    await userEvent.setup().click(screen.getByRole("button", { name: /Abrir filtros/ }));
    await userEvent.setup().click(screen.getByRole("button", { name: "Preset: Este mês" }));
    await waitFor(() => expect(requests.at(-1).searchParams.has("date_start")).toBe(true));
    expect(requests.at(-1).searchParams.has("date_end")).toBe(true);
    expect(requests.at(-1).searchParams.get("credit_card_id")).toBe("7");
  });
});

describe("CardAllTransactionsPage · recorte de tempo", () => {
  const history = {
    monthly_data: [
      { year: 2026, month: 8, month_name: "agosto 2026", invoice_id: 38, status: "paid", total_amount: "100.00", items_count: 3 },
      { year: 2026, month: 9, month_name: "setembro 2026", invoice_id: 39, status: "closed", total_amount: "200.00", items_count: 4 },
      { year: 2026, month: 10, month_name: "outubro 2026", invoice_id: 40, status: "open", total_amount: "300.00", items_count: 5 },
      { year: 2027, month: 1, month_name: "janeiro 2027", invoice_id: 50, status: "open", total_amount: "10.00", items_count: 1 },
    ],
  };
  const withHistory = (data = history) => server.use(http.get("*/v1/credit-cards/:id/invoices/history", () => HttpResponse.json(data)));
  const ids = (url) => url.searchParams.getAll("invoice_id").sort();

  it("abre na fatura aberta, sem intervalo de datas, e mostra o recorte num chip fixo", async () => {
    withHistory({ monthly_data: history.monthly_data.slice(0, 3) });
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText("Mercado")).toBeInTheDocument();
    expect(ids(requests.at(-1))).toEqual(["40"]);
    expect(requests.at(-1).searchParams.has("date_start")).toBe(false);
    expect(requests.at(-1).searchParams.has("date_end")).toBe(false);
    expect(screen.getByRole("button", { name: "Recorte de tempo: Fatura: Out. Ajustar." })).toBeInTheDocument();
  });

  it("abre na fatura atual do backend mesmo quando ela é do mês que o histórico não cobre", async () => {
    withHistory({ monthly_data: history.monthly_data.slice(0, 3).map((row) => ({ ...row, status: "closed" })) });
    server.use(http.get("*/v1/credit-cards/:id/invoices/current", () => HttpResponse.json({ month: "2026-11", invoice_id: 60, status: "open", total_amount: "5.00", items_count: 1, items: [] })));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText("Mercado")).toBeInTheDocument();
    expect(ids(requests.at(-1))).toEqual(["60"]);
    expect(screen.getByRole("button", { name: /Recorte de tempo: Fatura: Nov/ })).toBeInTheDocument();
  });

  /** Exporta o CSV e devolve os `filters_text` do pedido e as linhas que o diálogo mostrou (QA BUG-04). */
  const exportFiltersText = async (user) => {
    const exports = [];
    server.use(http.get("*/v1/transactions/export", ({ request }) => {
      exports.push(new URL(request.url));
      return new HttpResponse("\uFEFF", { headers: { "Content-Type": "text/csv; charset=utf-8" } });
    }));
    const realCreate = URL.createObjectURL;
    URL.createObjectURL = () => "blob:x";
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    try {
      await user.click(screen.getByRole("button", { name: /Exportar/ }));
      const dialog = await screen.findByRole("dialog", { name: "Exportar" });
      const shown = within(within(dialog).getByRole("list", { name: "Filtros ativos" })).getAllByRole("listitem").map((li) => li.textContent);
      await user.click(within(dialog).getByRole("button", { name: "Exportar PDF" }));
      await waitFor(() => expect(exports).toHaveLength(1));
      return { sent: exports[0].searchParams.getAll("filters_text"), shown };
    } finally {
      URL.createObjectURL = realCreate;
      click.mockRestore();
    }
  };

  it.each([
    ["Todas juntas (E)", "all"],
    ["Qualquer uma (OU)", "any"],
  ])("etiquetas no modo %s: o arquivo diz o modo e as etiquetas numa linha (QA BUG-01)", async (modeLabel, mode) => {
    withHistory({ monthly_data: history.monthly_data.slice(0, 3) });
    server.use(http.get("*/v1/tags", () => HttpResponse.json({ tags: [
      { id: "bbbbbbbb-1111-4111-8111-111111111111", name: "Farmácia", type: "custom" },
      { id: "bbbbbbbb-2222-4222-8222-222222222222", name: "Combustível", type: "custom" },
    ] })));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText("Mercado")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Abrir filtros/ }));
    await user.click(screen.getByRole("button", { name: /^Tags/ }));
    await user.click(await screen.findByRole("button", { name: "Tag Farmácia" }));
    await user.click(screen.getByRole("button", { name: "Tag Combustível" }));
    await user.click(screen.getByRole("button", { name: modeLabel }));
    await waitFor(() => expect(requests.at(-1).searchParams.getAll("tag_id")).toHaveLength(2));
    expect(requests.at(-1).searchParams.get("tag_match")).toBe(mode);
    const { sent, shown } = await exportFiltersText(user);
    const line = `Tags · ${modeLabel}: #Farmácia, #Combustível`;
    expect(sent.filter((text) => text.startsWith("Tags"))).toEqual([line]);
    expect(shown).toContain(line);
  });

  it("o arquivo diz a fatura com mês e ano, mesmo a do ano corrente (QA BUG-04)", async () => {
    withHistory({ monthly_data: history.monthly_data.slice(0, 3) });
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText("Mercado")).toBeInTheDocument();
    const user = userEvent.setup();
    const { sent, shown } = await exportFiltersText(user);
    expect(sent[0]).toBe("Fatura: Out/2026");
    expect(shown[0]).toBe("Fatura: Out/2026");
    // O chip da tela segue curto: o ano só falta onde a tela dá o contexto.
    expect(screen.getByRole("button", { name: "Recorte de tempo: Fatura: Out. Ajustar." })).toBeInTheDocument();
  });

  it("várias faturas saem todas nomeadas, com ano", async () => {
    withHistory({ monthly_data: history.monthly_data.slice(0, 3) });
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText("Mercado")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Recorte de tempo/ }));
    await user.click(screen.getByRole("checkbox", { name: "Fatura de setembro 2026" }));
    await waitFor(() => expect(ids(requests.at(-1))).toEqual(["39", "40"]));
    await user.keyboard("{Escape}");
    const { sent } = await exportFiltersText(user);
    expect(sent[0]).toBe("Faturas: Set/2026, Out/2026");
  });

  it("no modo Período o arquivo diz as datas do pedido, nunca 'Este mês'", async () => {
    withHistory({ monthly_data: history.monthly_data.slice(2, 3) });
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText("Mercado")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Recorte de tempo/ }));
    await user.click(screen.getByRole("button", { name: "Período livre" }));
    await user.click(screen.getByRole("button", { name: "Preset: Este mês" }));
    await waitFor(() => expect(requests.at(-1).searchParams.has("date_start")).toBe(true));
    const listed = requests.at(-1).searchParams;
    await user.keyboard("{Escape}");
    const { sent } = await exportFiltersText(user);
    const br = (ymd) => ymd.split("-").reverse().join("/");
    expect(sent[0]).toBe(`Período: ${br(listed.get("date_start"))} a ${br(listed.get("date_end"))}`);
  });

  it("marca várias faturas, manda os ids repetidos e põe o ano nas de outro ano", async () => {
    withHistory({ monthly_data: history.monthly_data.slice(0, 3) });
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText("Mercado")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Recorte de tempo/ }));
    await user.click(screen.getByRole("checkbox", { name: "Fatura de setembro 2026" }));
    await waitFor(() => expect(ids(requests.at(-1))).toEqual(["39", "40"]));
    expect(screen.getByRole("button", { name: "Recorte de tempo: Faturas: Set, Out. Ajustar." })).toBeInTheDocument();
  });

  it("mostra o ano da fatura que não é do ano corrente", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 11));
    withHistory({ monthly_data: history.monthly_data.map((row) => row.year === 2027 ? { ...row, status: "closed" } : row) });
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    try {
      expect(await screen.findByText("Mercado")).toBeInTheDocument();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: /Recorte de tempo/ }));
      await user.click(screen.getByRole("checkbox", { name: "Fatura de janeiro 2027" }));
      expect(await screen.findByRole("button", { name: /Faturas: Jan\/2027, Out|Faturas: Out, Jan\/2027/ })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("sem nenhuma fatura marcada não busca e pede para marcar", async () => {
    withHistory({ monthly_data: history.monthly_data.slice(2, 3) });
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText("Mercado")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Recorte de tempo/ }));
    const before = requests.length;
    await user.click(screen.getByRole("checkbox", { name: "Fatura de outubro 2026" }));
    expect(await screen.findByText("Marque ao menos uma fatura para ver os lançamentos.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Recorte de tempo: Nenhuma fatura. Ajustar." })).toBeInTheDocument();
    expect(requests.length).toBe(before);
  });

  it("no modo Período livre usa datas e abandona o filtro de fatura", async () => {
    withHistory({ monthly_data: history.monthly_data.slice(2, 3) });
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText("Mercado")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Recorte de tempo/ }));
    await user.click(screen.getByRole("button", { name: "Período livre" }));
    await user.click(screen.getByRole("button", { name: "Preset: Este mês" }));
    await waitFor(() => expect(requests.at(-1).searchParams.has("date_start")).toBe(true));
    expect(requests.at(-1).searchParams.has("invoice_id")).toBe(false);
    expect(screen.getByRole("button", { name: "Recorte de tempo: Período: Este mês. Ajustar." })).toBeInTheDocument();
  });
});

describe("CardAllTransactionsPage · saídas por mês/semana", () => {
  const money = (amount) => ({ amount, currency: "BRL" });
  const history = { monthly_data: [
    { year: 2026, month: 9, invoice_id: 39, status: "closed", total_amount: "200.00", items_count: 4 },
    { year: 2026, month: 10, invoice_id: 40, status: "open", total_amount: "300.00", items_count: 5 },
  ] };
  const summaryWith = (breakdown) => http.get("*/v1/transactions/summary", ({ request }) => {
    const url = new URL(request.url);
    const invoices = url.searchParams.getAll("invoice_id");
    const kind = invoices.length === 1 ? "week" : "invoice";
    return HttpResponse.json({ total_transactions: 3, by_currency: [money("90.00")], breakdown: { by_category: [{ category: "Alimentação", amount: money("90.00") }], by_month: [], ...breakdown[kind] } });
  });

  it("com uma fatura mostra as semanas dela, cruzando a virada de mês", async () => {
    server.use(http.get("*/v1/credit-cards/:id/invoices/history", () => HttpResponse.json({ monthly_data: history.monthly_data.slice(1) })));
    server.use(summaryWith({ week: { by_invoice: [], by_week: [{ week_start: "2026-09-28", amount: money("40.00") }, { week_start: "2026-10-05", amount: money("50.00") }] } }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const chart = await screen.findByRole("region", { name: "Saídas por mês e semana" });
    expect(await within(chart).findByRole("heading", { name: "Saídas por semana" })).toBeInTheDocument();
    const group = await within(chart).findByRole("group", { name: "Saídas por semana da fatura" });
    expect(within(group).getByText("28/09")).toBeInTheDocument();
    expect(within(group).getByText("05/10")).toBeInTheDocument();
  });

  it("com várias faturas desenha uma barra por fatura e o clique desmarca a fatura", async () => {
    server.use(http.get("*/v1/credit-cards/:id/invoices/history", () => HttpResponse.json(history)));
    const calls = [];
    server.use(http.get("*/v1/transactions/summary", ({ request }) => {
      const url = new URL(request.url);
      calls.push(url);
      const ids = url.searchParams.getAll("invoice_id");
      return HttpResponse.json({ total_transactions: 3, by_currency: [money("90.00")], breakdown: { by_category: [], by_month: [], by_week: ids.length === 1 ? [{ week_start: "2026-10-05", amount: money("50.00") }] : [], by_invoice: ids.length === 1 ? [] : [{ invoice_id: 39, credit_card_id: 7, year: 2026, month: 9, amount: money("40.00") }, { invoice_id: 40, credit_card_id: 7, year: 2026, month: 10, amount: money("50.00") }] } });
    }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Saídas por semana" });
    await user.click(screen.getByRole("button", { name: /Recorte de tempo/ }));
    await user.click(screen.getByRole("checkbox", { name: "Fatura de setembro 2026" }));
    const sept = await screen.findByRole("button", { name: /Fatura de Set 2026/ });
    expect(sept).toHaveAttribute("aria-pressed", "true");
    // a barra vem da consulta SEM o recorte de fatura, para que fatura desmarcada também apareça
    expect(calls.some((url) => url.searchParams.getAll("invoice_id").length === 0 && url.searchParams.get("credit_card_id") === "7")).toBe(true);
    await user.click(sept);
    await waitFor(() => expect(screen.getByRole("button", { name: "Recorte de tempo: Fatura: Out. Ajustar." })).toBeInTheDocument());
  });

  it("sem fatura marcada pede para marcar em vez de desenhar zero", async () => {
    server.use(http.get("*/v1/credit-cards/:id/invoices/history", () => HttpResponse.json({ monthly_data: history.monthly_data.slice(1) })));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Saídas por semana" });
    await user.click(screen.getByRole("button", { name: /Recorte de tempo/ }));
    await user.click(screen.getByRole("checkbox", { name: "Fatura de outubro 2026" }));
    expect(await screen.findByText("Marque ao menos uma fatura pra ver as saídas.")).toBeInTheDocument();
  });

  it("a legenda do donut isola a categoria na query da tela inteira", async () => {
    server.use(http.get("*/v1/tags/catalog", () => HttpResponse.json({ categories: [{ id: "food", label: "Alimentação", system_key: "food", color: "#059669" }] })));
    server.use(http.get("*/v1/credit-cards/:id/invoices/history", () => HttpResponse.json({ monthly_data: history.monthly_data.slice(1) })));
    server.use(summaryWith({ week: { by_invoice: [], by_week: [] } }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Filtrar por Alimentação" }));
    await waitFor(() => expect(requests.at(-1).searchParams.getAll("category").length).toBeGreaterThan(0));
    expect(screen.getByRole("button", { name: "Filtrar por Alimentação" })).toHaveAttribute("aria-pressed", "true");
  });

  it("filtrar pela categoria oferece Desfazer/Refazer, como em /transactions", async () => {
    server.use(http.get("*/v1/tags/catalog", () => HttpResponse.json({ categories: [{ id: "food", label: "Alimentação", system_key: "food", color: "#059669" }] })));
    server.use(http.get("*/v1/credit-cards/:id/invoices/history", () => HttpResponse.json({ monthly_data: history.monthly_data.slice(1) })));
    server.use(summaryWith({ week: { by_invoice: [], by_week: [] } }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    const food = await screen.findByRole("button", { name: "Filtrar por Alimentação" });
    // abrir a tela e escolher a fatura padrão não são passos do usuário
    expect(screen.queryByTestId("ledger-history")).toBeNull();
    await user.click(food);
    const undo = await screen.findByRole("button", { name: "Desfazer: remover Alimentação" });
    await user.click(undo);
    await waitFor(() => expect(screen.getByRole("button", { name: "Filtrar por Alimentação" })).toHaveAttribute("aria-pressed", "false"));
    await user.click(await screen.findByRole("button", { name: "Refazer: aplicar Alimentação" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Filtrar por Alimentação" })).toHaveAttribute("aria-pressed", "true"));
  });

  it("link para fatura inexistente cai na padrão sem oferecer Desfazer", async () => {
    route.search = { fc_inv: "2020-01" };
    server.use(http.get("*/v1/credit-cards/:id/invoices/history", () => HttpResponse.json({ monthly_data: history.monthly_data.slice(1) })));
    server.use(summaryWith({ week: { by_invoice: [], by_week: [] } }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByRole("button", { name: "Recorte de tempo: Fatura: Out. Ajustar." })).toBeInTheDocument();
    expect(screen.queryByTestId("ledger-history")).toBeNull();
    route.search = {};
  });

  it("clicar numa semana recorta a lista nas datas dela e mantém as outras barras", async () => {
    server.use(http.get("*/v1/credit-cards/:id/invoices/history", () => HttpResponse.json({ monthly_data: history.monthly_data.slice(1) })));
    server.use(summaryWith({ week: { by_invoice: [], by_week: [{ week_start: "2026-10-05", amount: money("50.00") }, { week_start: "2026-10-12", amount: money("40.00") }] } }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /Semana de 05\/10/ }));
    await waitFor(() => expect(requests.some((url) => url.searchParams.get("date_start") === "2026-10-05" && url.searchParams.get("date_end") === "2026-10-11")).toBe(true));
    expect(await screen.findByTestId("week-chip")).toHaveTextContent("Semana 05/10–11/10");
    // as outras semanas continuam no gráfico (consulta sem o recorte de datas)
    expect(screen.getByRole("button", { name: /Semana de 12\/10/ })).toHaveAttribute("aria-pressed", "false");
    await user.click(screen.getByTestId("week-chip"));
    await waitFor(() => expect(screen.queryByTestId("week-chip")).toBeNull());
  });

  it("no mobile a semana escolhida no sheet aparece como chip removível", async () => {
    server.use(http.get("*/v1/credit-cards/:id/invoices/history", () => HttpResponse.json({ monthly_data: history.monthly_data.slice(1) })));
    server.use(summaryWith({ week: { by_invoice: [], by_week: [{ week_start: "2026-10-05", amount: money("50.00") }] } }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /Resumo e saídas do recorte/ }));
    await user.click(await screen.findByRole("button", { name: /Semana de 05\/10/ }));
    await user.click(screen.getByRole("button", { name: "Fechar resumo" }));
    const chip = await screen.findByTestId("week-chip");
    expect(chip).toHaveTextContent("Semana 05/10–11/10");
    await user.click(chip);
    await waitFor(() => expect(screen.queryByTestId("week-chip")).toBeNull());
  });

  it("no sheet de Resumo a categoria marcada aparece com 'Limpar seleção', que remove o filtro", async () => {
    server.use(http.get("*/v1/tags/catalog", () => HttpResponse.json({ categories: [{ id: "food", label: "Alimentação", system_key: "food", color: "#059669" }] })));
    server.use(summaryWith({}));
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Resumo e saídas do recorte" }));
    const sheet = screen.getByRole("dialog", { name: "Resumo e saídas do recorte" });
    expect(within(sheet).queryByRole("button", { name: "Limpar seleção" })).not.toBeInTheDocument();
    await user.click(await within(sheet).findByRole("button", { name: "Filtrar por Alimentação" }));
    const lastList = () => requests.filter((url) => url.pathname.endsWith("/v1/transactions")).at(-1);
    await waitFor(() => expect(lastList().searchParams.getAll("category")).toHaveLength(1));
    expect(within(sheet).getByText(/Categorias selecionadas/)).toHaveTextContent("Alimentação");
    await user.click(within(sheet).getByRole("button", { name: "Limpar seleção" }));
    await waitFor(() => expect(lastList().searchParams.getAll("category")).toHaveLength(0));
    expect(within(sheet).getByRole("button", { name: "Fechar resumo" })).toHaveFocus();
    expect(within(sheet).queryByRole("button", { name: "Limpar seleção" })).not.toBeInTheDocument();
  });

  it("o Escape fecha o sheet de filtros com a animação de saída, como o botão Fechar", async () => {
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Filtros" }));
    const sheet = screen.getByRole("dialog", { name: "Filtros dos lançamentos" });
    await user.keyboard("{Escape}");
    expect(sheet).toBeInTheDocument();
    expect(sheet.style.animation).toContain("sheetDown");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Filtros dos lançamentos" })).not.toBeInTheDocument());
  });

  it("Limpar tudo volta também a seleção de fatura ao padrão", async () => {
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    expect(await screen.findByText("Mercado")).toBeInTheDocument();
    const initial = requests.at(-1).searchParams.getAll("invoice_id");
    await user.click(screen.getByRole("button", { name: /Abrir filtros/ }));
    await user.click(screen.getByRole("button", { name: "Tipo" }));
    await user.click(screen.getByRole("button", { name: /^Despesa/ }));
    await user.click(screen.getByRole("button", { name: "Limpar tudo" }));
    await waitFor(() => expect(requests.at(-1).searchParams.has("type")).toBe(false));
    expect(requests.at(-1).searchParams.getAll("invoice_id")).toEqual(initial);
  });

  it("no mobile há menu de densidade e agrupamento por data", async () => {
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /Densidade da lista/ }));
    await user.click(screen.getByRole("menuitemradio", { name: "Compacto" }));
    expect(screen.getByRole("button", { name: /Densidade da lista: Compacto/ })).toBeInTheDocument();
  });
});

describe("CardAllTransactionsPage · ações do ledger", () => {
  const tag = (id, label) => ({ categoria: [{ id, name: label, label, type: "category" }] });
  const ledger = [
    { id: 11, date: "2026-10-02", description: "Notebook", value: 100, value_currency: "BRL", type: "expense", status: "confirmed", tags: tag("c1", "Compras"), installment_info: [{ installment_number: 3, total_installments: 10, due_date: "2026-10-15", amount: 100 }] },
    { id: 12, date: "2026-10-02", description: "Padaria", value: 20, value_currency: "BRL", type: "expense", status: "confirmed", tags: tag("c2", "Alimentação") },
  ];
  const withLedger = (rows = ledger) => server.use(
    http.get("*/v1/transactions", ({ request }) => {
      requests.push(new URL(request.url));
      return HttpResponse.json({ data: rows, pagination: { total: rows.length, page: 1, limit: 30, pages: 1, has_next: false, has_prev: false } });
    }),
    // Como no backend real: o catálogo de estorno tem categorias próprias, as de despesa não valem para refund.
    http.get("*/v1/tags/catalog", ({ request }) => HttpResponse.json({ categories: new URL(request.url).searchParams.get("transaction_type") === "refund"
      ? [{ id: "r1", label: "Não classificado", system_key: "unclassified", color: "#6B7280" }]
      : [{ id: "c1", label: "Compras", system_key: "shopping", color: "#2563EB" }, { id: "c3", label: "Lazer", system_key: "fun", color: "#059669" }] })),
  );

  it("mostra Parcela, Restam, Fim previsto e o subtotal do dia", async () => {
    withLedger();
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    expect(await screen.findByText("Notebook")).toBeInTheDocument();
    const list = screen.getByRole("list");
    expect(within(list).getByText("3/10")).toBeInTheDocument();
    expect(within(list).getByText(/7×/)).toBeInTheDocument();
    expect(within(list).getByText("mai/27")).toBeInTheDocument();
    expect(within(list).getByText(/2 itens/)).toBeInTheDocument();
    expect(within(list).getByText(/120,00/)).toBeInTheDocument();
  });

  const pickAllAndOpenCategorize = async (user) => {
    await screen.findByText("Notebook");
    await user.click(screen.getByRole("checkbox", { name: "Selecionar lançamentos carregados" }));
    await user.click(screen.getByRole("button", { name: "Categorizar" }));
    const dialog = screen.getByRole("dialog", { name: "Categorizar lançamentos" });
    await user.selectOptions(within(dialog).getByLabelText("Nova categoria"), "c3");
    return dialog;
  };

  it("categoriza em lote com UM PATCH /transactions/bulk (ids + categoria), sem PUT por linha", async () => {
    withLedger();
    const bulk = [];
    let puts = 0;
    server.use(
      http.patch("*/v1/transactions/bulk", async ({ request }) => { bulk.push({ org: new URL(request.url).searchParams.get("organization_id"), body: await request.json() }); return HttpResponse.json({ updated_ids: [11, 12], count: 2 }); }),
      http.put("*/v1/transactions/:id", () => { puts += 1; return HttpResponse.json({}); }),
    );
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    const dialog = await pickAllAndOpenCategorize(user);
    await user.click(within(dialog).getByRole("button", { name: "Aplicar categoria" }));
    expect(await screen.findByText("2 lançamentos recategorizados.")).toBeInTheDocument();
    expect(bulk).toEqual([{ org: ORG_ID, body: { ids: [11, 12], category_tag_id: "c3" } }]);
    expect(puts).toBe(0);
  });

  it("categoriza em lote sem tocar nos estornos selecionados", async () => {
    withLedger([...ledger, { id: 13, date: "2026-10-03", description: "Estorno loja", value: 5, value_currency: "BRL", type: "refund", status: "confirmed", tags: tag("r1", "Não classificado") }]);
    const sent = [];
    server.use(http.patch("*/v1/transactions/bulk", async ({ request }) => { sent.push(await request.json()); return HttpResponse.json({ updated_ids: [11, 12], count: 2 }); }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    const dialog = await pickAllAndOpenCategorize(user);
    expect(dialog).toHaveTextContent("1 estorno fica de fora");
    await user.click(within(dialog).getByRole("button", { name: "Aplicar categoria" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].ids.sort()).toEqual([11, 12]);
  });

  it("lote recusado (422 bulk_rejected) é tudo ou nada: diz o motivo e o lançamento, e repetir reenvia o mesmo lote", async () => {
    withLedger();
    const attempts = [];
    server.use(http.patch("*/v1/transactions/bulk", async ({ request }) => {
      attempts.push((await request.json()).ids);
      return attempts.length === 1
        ? HttpResponse.json({ detail: { code: "bulk_rejected", message: "Bulk rejected", failures: [{ id: 12, reason: "category_not_allowed_for_type" }] } }, { status: 422 })
        : HttpResponse.json({ updated_ids: [11, 12], count: 2 });
    }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    const dialog = await pickAllAndOpenCategorize(user);
    await user.click(within(dialog).getByRole("button", { name: "Aplicar categoria" }));
    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent("2 de 2 não puderam ser alterados.");
    expect(alert).toHaveTextContent("Nada foi alterado: a categoria escolhida não aceita o tipo de um dos lançamentos (Padaria).");
    expect(alert).not.toHaveTextContent("já foram");
    await user.click(within(dialog).getByRole("button", { name: "Aplicar categoria" }));
    await waitFor(() => expect(attempts).toEqual([[11, 12], [11, 12]]));
  });

  it("falha de servidor no lote não inventa causa e convida a tentar de novo", async () => {
    withLedger();
    server.use(http.patch("*/v1/transactions/bulk", () => new HttpResponse(null, { status: 500 })));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    const dialog = await pickAllAndOpenCategorize(user);
    await user.click(within(dialog).getByRole("button", { name: "Aplicar categoria" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("2 de 2 não puderam ser alterados. Tente novamente.");
  });

  it("mover parcela de fatura paga diz a causa em vez de pedir para tentar de novo", async () => {
    withLedger();
    server.use(http.patch("*/v1/credit-cards/:card/installments/:tx/move-invoice", () => HttpResponse.json(
      { detail: { error: "PAID_INVOICE_IMMUTABLE", message: "Reabra a fatura paga antes de alterar seus lançamentos.", type: "business_logic" } },
      { status: 409 },
    )));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByText("Notebook");
    await user.click(await screen.findByRole("button", { name: "Ver detalhes de Notebook" }));
    await user.click(within(screen.getByRole("dialog", { name: "Detalhes do lançamento" })).getByRole("button", { name: /Mover para outra fatura/ }));
    const dialog = await screen.findByRole("dialog", { name: /Mover parcela/ });
    await user.selectOptions(within(dialog).getByRole("combobox"), within(dialog).getAllByRole("option")[1]);
    await user.click(within(dialog).getByRole("button", { name: "Mover parcela" }));
    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent("1 de 1 não puderam ser alterados. Reabra a fatura paga antes de alterar seus lançamentos.");
    expect(alert).not.toHaveTextContent("Tente novamente");
  });

  it("recusa sem mensagem própria (ou 5xx) segue pedindo para tentar de novo, sem inventar causa", async () => {
    withLedger();
    server.use(http.patch("*/v1/credit-cards/:card/installments/:tx/move-invoice", () => HttpResponse.json({ detail: "" }, { status: 409 })));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByText("Notebook");
    await user.click(await screen.findByRole("button", { name: "Ver detalhes de Notebook" }));
    await user.click(within(screen.getByRole("dialog", { name: "Detalhes do lançamento" })).getByRole("button", { name: /Mover para outra fatura/ }));
    const dialog = await screen.findByRole("dialog", { name: /Mover parcela/ });
    await user.selectOptions(within(dialog).getByRole("combobox"), within(dialog).getAllByRole("option")[1]);
    await user.click(within(dialog).getByRole("button", { name: "Mover parcela" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("1 de 1 não puderam ser alterados. Tente novamente.");
  });

  it("em todos os cartões o detalhe não oferece mover nem estornar (a ação é do cartão da tela)", async () => {
    withLedger();
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByText("Notebook");
    await user.click(screen.getByRole("button", { name: /Abrir filtros/ }));
    await user.click(screen.getByRole("button", { name: "Cartão" }));
    await user.click(screen.getByRole("button", { name: "Todos os cartões" }));
    await user.click(await screen.findByRole("button", { name: "Ver detalhes de Notebook" }));
    const detail = screen.getByRole("dialog", { name: "Detalhes do lançamento" });
    expect(within(detail).queryByRole("button", { name: /Mover para outra fatura/ })).not.toBeInTheDocument();
    expect(within(detail).queryByRole("button", { name: /Lançar estorno/ })).not.toBeInTheDocument();
  });

  it("move só as parcelas para a fatura escolhida e avisa dos itens à vista", async () => {
    withLedger();
    const moves = [];
    server.use(http.patch("*/v1/credit-cards/:card/installments/:tx/move-invoice", async ({ request, params }) => { moves.push({ card: params.card, tx: params.tx, body: await request.json() }); return HttpResponse.json({ success: true, message: "ok" }); }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByText("Notebook");
    await user.click(screen.getByRole("checkbox", { name: "Selecionar lançamentos carregados" }));
    await user.click(screen.getByRole("button", { name: "Mover parcela" }));
    const dialog = screen.getByRole("dialog", { name: "Mover parcela de fatura" });
    expect(dialog).toHaveTextContent("1 item(ns) à vista foram ignorados");
    const option = within(dialog).getAllByRole("option").find((entry) => /dezembro 2026/.test(entry.textContent));
    await user.selectOptions(within(dialog).getByLabelText("Fatura de destino"), option.value);
    await user.click(within(dialog).getByRole("button", { name: "Mover parcela" }));
    await waitFor(() => expect(moves).toHaveLength(1));
    expect(moves[0]).toEqual({ card: "7", tx: "11", body: { target_year: 2026, target_month: 12 } });
  });

  it("Lançar estorno entrega a compra ao painel oficial de Nova transação, sem diálogo próprio", async () => {
    withLedger();
    const onRefund = vi.fn();
    render(<CardAllTransactionsPage organizationId={ORG_ID} onRefund={onRefund} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Ver detalhes de Notebook" }));
    await user.click(screen.getByRole("button", { name: /Lançar estorno desta compra/ }));
    expect(onRefund).toHaveBeenCalledWith(expect.objectContaining({ transactionId: 11, cardId: 7, description: "Notebook", amount: 1000, category: "Compras" }));
    expect(screen.queryByRole("dialog", { name: "Detalhes do lançamento" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Lançar estorno" })).not.toBeInTheDocument();
  });

  it("sem o painel oficial disponível a tela não oferece estorno", async () => {
    withLedger();
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Ver detalhes de Notebook" }));
    expect(screen.queryByRole("button", { name: /Lançar estorno desta compra/ })).not.toBeInTheDocument();
  });

  const realBlobUrl = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  afterEach(() => { URL.createObjectURL = realBlobUrl.create; URL.revokeObjectURL = realBlobUrl.revoke; vi.restoreAllMocks(); });
  const stubDownload = () => {
    const created = [];
    const names = [];
    URL.createObjectURL = (blob) => { created.push(blob); return "blob:x"; };
    URL.revokeObjectURL = () => {};
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function clicked() { names.push(this.download); });
    return { created, names };
  };
  const openExport = async (user) => {
    await screen.findByText("Linha 1");
    await user.click(screen.getByRole("button", { name: /Exportar/ }));
    return screen.findByRole("dialog", { name: "Exportar" });
  };
  const withTwoPages = () => server.use(http.get("*/v1/transactions", ({ request }) => {
    const url = new URL(request.url);
    requests.push(url);
    const page = Number(url.searchParams.get("page"));
    return HttpResponse.json({ data: [{ id: page, date: "2026-10-02", description: `Linha ${page}`, value: 5, value_currency: "BRL", type: "expense", status: "paid" }], pagination: { total: 2, page, limit: 30, pages: 2, has_next: page === 1, has_prev: page > 1 } });
  }));

  it("exporta o conjunto inteiro pelo servidor, com os mesmos filtros da lista e sem paginar nem ordenar", async () => {
    withTwoPages();
    const summaries = [];
    server.use(http.get("*/v1/transactions/summary", ({ request }) => {
      summaries.push(new URL(request.url));
      return HttpResponse.json({ total_transactions: 2, total_income: null, total_expenses: { amount: "10.00", currency: "BRL" }, total_refunds: { amount: "0.00", currency: "BRL" }, balance: { amount: "-10.00", currency: "BRL" }, unsettled_count: 0, breakdown: { by_category: [], by_month: [] } });
    }));
    const exports = [];
    server.use(http.get("*/v1/transactions/export", ({ request }) => {
      exports.push(new URL(request.url));
      return new HttpResponse("\uFEFF\"Data\",\"Descrição\"\r\n\"2026-10-02\",\"Linha 1\"\r\n\"2026-10-02\",\"Linha 2\"", { headers: { "Content-Type": "text/csv; charset=utf-8" } });
    }));
    const { created, names } = stubDownload();
    route.search = { fc_q: "Linha" };
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    const dialog = await openExport(user);
    expect(dialog).toHaveTextContent("2 lançamentos");
    await user.click(within(dialog).getByRole("button", { name: "CSV" })); // este teste lê o CSV
    await user.click(within(dialog).getByRole("button", { name: "Exportar CSV" }));
    await waitFor(() => expect(created).toHaveLength(1));
    expect(await created[0].text()).toContain("Linha 2");
    expect([...new Uint8Array(await created[0].arrayBuffer()).slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    // G3-1-02: o arquivo descreve o PRÓPRIO recorte (título, filtros em texto, nome) — sem isso o servidor
    // escrevia "Sem filtros: todos os lançamentos" num arquivo filtrado por cartão e busca.
    expect(names[0]).toBe(`cartao-azul-7112-${todayLocalYmd()}.csv`);
    const listed = requests.at(-1).searchParams;
    const asked = exports[0].searchParams;
    expect(asked.get("title")).toBe("Lançamentos · Azul •7112");
    expect(asked.get("file_prefix")).toBe("cartao-azul-7112");
    const filtersText = asked.getAll("filters_text");
    expect(filtersText).toContain("Busca: Linha");
    expect(filtersText.length).toBeGreaterThanOrEqual(2); // o recorte de fatura/período vem junto da busca
    expect(filtersText.some((text) => /Sem filtros/.test(text))).toBe(false);
    // QA BUG-04: o recorte de tempo sai com ano (o arquivo é lido fora da tela), nunca "Fatura: Out" nem "Este mês".
    expect(filtersText[0]).toBe("Período: todo o histórico");
    expect(asked.get("timezone")).toBeTruthy();
    expect(asked.get("organization_id")).toBe(ORG_ID);
    expect(asked.get("format")).toBe("csv");
    expect(asked.get("credit_card_id")).toBe("7");
    expect(asked.get("description")).toBe("Linha");
    for (const key of ["page", "limit", "sort_by", "sort_order"]) expect(asked.has(key)).toBe(false);
    // Tudo o que a lista filtrou o export também filtra (menos paginação e ordem).
    for (const [key, value] of listed.entries()) if (!["page", "limit", "sort_by", "sort_order"].includes(key)) expect(asked.getAll(key)).toContain(value);
    expect(requests.some((url) => url.searchParams.get("page") === "2")).toBe(false);
    // O card da tela e o painel usam o resumo com a moeda do recorte (D1): tela e arquivo saem do mesmo cálculo,
    // com os mesmos filtros que o arquivo leva.
    const screenSummary = summaries.at(-1).searchParams;
    expect(screenSummary.get("slice_currency")).toBe("true");
    // Nos dois sentidos (G3-2-09): os filtros do arquivo são exatamente os do resumo da tela, nem um a mais.
    const FILE_ONLY = ["format", "content", "title", "filters_text", "file_prefix", "timezone", "locale"];
    const filtersOf = (params, skip) => Object.fromEntries([...new Set(params.keys())].filter((key) => !skip.includes(key)).map((key) => [key, params.getAll(key)]));
    expect(filtersOf(asked, FILE_ONLY)).toEqual(filtersOf(screenSummary, ["include_breakdown", "slice_currency", "locale"]));
    expect(within(dialog).getByTestId("export-totals")).toHaveTextContent(/-?R\$\s*10,00/);
  });

  it("resumo do recorte que falha aparece no painel e o Exportar fica parado, sem 'carregando' para sempre (G3-2-03)", async () => {
    withTwoPages();
    server.use(http.get("*/v1/transactions/summary", () => new HttpResponse(null, { status: 500 })));
    let asked = 0;
    server.use(http.get("*/v1/transactions/export", () => { asked += 1; return new HttpResponse("x"); }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    const dialog = await openExport(user);
    const totals = within(dialog).getByRole("region", { name: "Totais do relatório" });
    expect(await within(totals).findByRole("alert")).toHaveTextContent(/Não foi possível calcular os totais: .+/);
    expect(totals).not.toHaveTextContent("Os totais ainda estão carregando.");
    const button = within(dialog).getByRole("button", { name: "Exportar PDF" });
    expect(button).toBeDisabled();
    await user.click(button);
    expect(asked).toBe(0);
  });

  it("o recorte acima do limite diz o tamanho e pede para estreitar os filtros", async () => {
    withTwoPages();
    server.use(http.get("*/v1/transactions/export", () => HttpResponse.json({ detail: { code: "export_too_large", message: "Too large", total: 25000, limit: 20000 } }, { status: 422 })));
    const { created } = stubDownload();
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    const dialog = await openExport(user);
    await user.click(within(dialog).getByRole("button", { name: "Exportar PDF" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("O recorte tem 25.000 lançamentos e o limite por arquivo é 20.000. Estreite os filtros e exporte de novo.");
    expect(created).toHaveLength(0);
  });

  it("extrato que mudou durante a leitura (409) pede para exportar de novo; falha sem causa fala o genérico", async () => {
    withTwoPages();
    let calls = 0;
    server.use(http.get("*/v1/transactions/export", () => { calls += 1; return calls === 1 ? HttpResponse.json({ detail: { code: "export_changed", message: "changed" } }, { status: 409 }) : new HttpResponse(null, { status: 500 }); }));
    stubDownload();
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    const dialog = await openExport(user);
    await user.click(within(dialog).getByRole("button", { name: "Exportar PDF" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("O extrato mudou enquanto o arquivo era preparado. Exporte de novo.");
    await user.click(within(dialog).getByRole("button", { name: "Exportar PDF" }));
    await waitFor(() => expect(within(dialog).getByRole("alert")).toHaveTextContent("Não foi possível preparar a exportação. Tente novamente."));
  });

  it("recorte acima do limite do arquivo avisa no painel antes de pedir e não deixa exportar", async () => {
    server.use(http.get("*/v1/transactions", () => HttpResponse.json({ data: [{ id: 1, date: "2026-09-01", description: "Linha 1", value: 5, value_currency: "BRL", type: "expense" }], pagination: { total: 25000, page: 1, limit: 30, pages: 834, has_next: true, has_prev: false } })));
    let asked = 0;
    server.use(http.get("*/v1/transactions/export", () => { asked += 1; return new HttpResponse("x"); }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    const dialog = await openExport(user);
    expect(within(dialog).getByRole("alert")).toHaveTextContent("O recorte tem 25.000 lançamentos e o limite por arquivo é 20.000");
    expect(within(dialog).getByRole("button", { name: "Exportar PDF" })).toBeDisabled();
    expect(asked).toBe(0);
  });

  it("outra recusa de negócio do servidor mostra a mensagem dele em vez de pedir para tentar de novo", async () => {
    withTwoPages();
    server.use(http.get("*/v1/transactions/export", () => HttpResponse.json({ detail: { code: "plan_limit", message: "Seu plano não inclui exportação." } }, { status: 422 })));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    const dialog = await openExport(user);
    await user.click(within(dialog).getByRole("button", { name: "Exportar PDF" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Seu plano não inclui exportação.");
  });

  it("os formatos são os do exportador do servidor; nada é gerado no navegador", async () => {
    withTwoPages();
    const printed = [];
    const realCreate = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((name, ...rest) => { if (name === "iframe") printed.push(name); return realCreate(name, ...rest); });
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    const dialog = await openExport(user);
    const formats = within(within(dialog).getByRole("group", { name: "Formato do arquivo" })).getAllByRole("button").map((button) => button.textContent);
    expect(formats).toEqual(AVAILABLE_EXPORT_FORMATS.map((key) => FORMAT_OPTIONS[key].label));
    // A página não lê o recorte página a página para montar arquivo: só o servidor lê.
    expect(requests.some((url) => url.searchParams.get("page") === "2")).toBe(false);
    expect(printed).toHaveLength(0);
  });

  const semDono = { id: 21, date: "2026-10-02", description: "Sem dono", value: 9, value_currency: "BRL", type: "expense", status: "confirmed" };
  const uncategorizedItem = (ids, suggestions = []) => ({ kind: "uncategorized", title: `${ids.length} ${ids.length === 1 ? "item sem categoria" : "itens sem categoria"}`, detail: "Sem dono", transaction_ids: ids, suggestions });
  const withAssistant = (items, scanned = 140) => server.use(http.get("*/v1/transactions/assistant", ({ request }) => {
    assistantRequests.push(new URL(request.url));
    return HttpResponse.json({ scanned, alert_count: items.filter((item) => item.kind !== "insight").length, items });
  }));
  const assistantRequests = [];
  afterEach(() => { assistantRequests.length = 0; });

  it("o Assistente lê o recorte INTEIRO no servidor e abre a categorização inclusive do que não está carregado", async () => {
    withLedger([semDono, ledger[1]]);
    withAssistant([uncategorizedItem([21, 9001])]);
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByText("Sem dono");
    expect(await screen.findByLabelText("1 alerta")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Assistente/ }));
    const drawer = screen.getByRole("dialog", { name: "Assistente" });
    expect(drawer).toHaveTextContent("140 lançamentos do recorte, não só os carregados na tela");
    expect(within(drawer).getByText("2 itens sem categoria")).toBeInTheDocument();
    await user.click(within(drawer).getByRole("button", { name: "Categorizar" }));
    expect(screen.getByRole("dialog", { name: "Categorizar lançamentos" })).toHaveTextContent("2 lançamentos selecionados");
  });

  it("o Assistente pergunta com os mesmos filtros da lista, sem paginar nem ordenar", async () => {
    route.search = { fc_q: "Sem" };
    withLedger([semDono]);
    withAssistant([]);
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    await screen.findByText("Sem dono");
    await waitFor(() => expect(assistantRequests.length).toBeGreaterThan(0));
    const asked = assistantRequests.at(-1).searchParams;
    expect(asked.get("organization_id")).toBe(ORG_ID);
    expect(asked.get("credit_card_id")).toBe("7");
    expect(asked.get("description")).toBe("Sem");
    for (const key of ["page", "limit", "sort_by", "sort_order"]) expect(asked.has(key)).toBe(false);
  });

  it("Aplicar sugestão categoriza pelo lote com os ids do servidor, só quando o usuário clica, e o Assistente é relido", async () => {
    withLedger([semDono, ledger[1]]);
    let phase = 0;
    server.use(http.get("*/v1/transactions/assistant", () => {
      phase += 1;
      return HttpResponse.json(phase === 1
        ? { scanned: 140, alert_count: 1, items: [uncategorizedItem([21, 9001], [{ category_tag_id: "c3", category_name: "Lazer (servidor)", transaction_ids: [21, 9001], basis: "a organização já usou esta categoria 3× para a mesma descrição" }])] }
        : { scanned: 140, alert_count: 0, items: [] });
    }));
    const bulk = [];
    server.use(http.patch("*/v1/transactions/bulk", async ({ request }) => { bulk.push(await request.json()); return HttpResponse.json({ updated_ids: [21, 9001], count: 2 }); }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByText("Sem dono");
    await screen.findByLabelText("1 alerta");
    expect(bulk).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: /Assistente/ }));
    const drawer = screen.getByRole("dialog", { name: "Assistente" });
    expect(drawer).toHaveTextContent("a organização já usou esta categoria 3× para a mesma descrição");
    await user.click(within(drawer).getByRole("button", { name: "Aplicar sugestão: Lazer (2)" }));
    expect(await screen.findByText("2 lançamentos recategorizados como Lazer.")).toBeInTheDocument();
    expect(bulk).toEqual([{ ids: [21, 9001], category_tag_id: "c3" }]);
    await waitFor(() => expect(screen.queryByLabelText("1 alerta")).not.toBeInTheDocument());
  });

  it("sugestão recusada pelo servidor diz o motivo no próprio Assistente e nada é dado como feito", async () => {
    withLedger([semDono, ledger[1]]);
    withAssistant([uncategorizedItem([21], [{ category_tag_id: "c3", category_name: "Lazer", transaction_ids: [21], basis: "x" }])]);
    server.use(http.patch("*/v1/transactions/bulk", () => HttpResponse.json({ detail: { code: "bulk_rejected", message: "x", failures: [{ id: 21, reason: "invalid_category" }] } }, { status: 422 })));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByText("Sem dono");
    await screen.findByLabelText("1 alerta");
    await user.click(screen.getByRole("button", { name: /Assistente/ }));
    const drawer = screen.getByRole("dialog", { name: "Assistente" });
    await user.click(within(drawer).getByRole("button", { name: /Aplicar sugestão/ }));
    expect(await within(drawer).findByText(/Nada foi alterado: a categoria escolhida não está mais disponível/)).toBeInTheDocument();
    expect(screen.queryByText(/recategorizado/)).not.toBeInTheDocument();
  });

  it("antes da resposta o Assistente não afirma que nada foi encontrado nem fala em 0 lançamentos", async () => {
    withLedger([semDono]);
    server.use(http.get("*/v1/transactions/assistant", async () => { await new Promise((resolve) => setTimeout(resolve, 1500)); return HttpResponse.json({ scanned: 3, alert_count: 0, items: [] }); }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByText("Sem dono");
    await user.click(screen.getByRole("button", { name: /Assistente/ }));
    const drawer = screen.getByRole("dialog", { name: "Assistente" });
    expect(within(drawer).getByText("Analisando o recorte…")).toBeInTheDocument();
    expect(drawer).not.toHaveTextContent("0 lançamentos");
    expect(within(drawer).queryByText("Nada fora do comum no recorte.")).not.toBeInTheDocument();
    expect(await within(drawer).findByText("Nada fora do comum no recorte.", {}, { timeout: 4000 })).toBeInTheDocument();
  });

  it("falha na leitura do Assistente oferece tentar de novo, e a nova tentativa traz o resultado", async () => {
    withLedger([semDono]);
    let calls = 0;
    server.use(http.get("*/v1/transactions/assistant", () => { calls += 1; return calls === 1 ? new HttpResponse(null, { status: 502 }) : HttpResponse.json({ scanned: 3, alert_count: 1, items: [uncategorizedItem([21])] }); }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByText("Sem dono");
    await user.click(screen.getByRole("button", { name: /Assistente/ }));
    const drawer = screen.getByRole("dialog", { name: "Assistente" });
    expect(await within(drawer).findByRole("alert")).toHaveTextContent("Não foi possível analisar o recorte agora.");
    await user.click(within(drawer).getByRole("button", { name: "Tentar de novo" }));
    expect(await within(drawer).findByText("1 item sem categoria")).toBeInTheDocument();
  });

  it("recorte grande só é analisado quando o Assistente é aberto", async () => {
    server.use(http.get("*/v1/transactions", () => HttpResponse.json({ data: [semDono], pagination: { total: 6000, page: 1, limit: 30, pages: 200, has_next: true, has_prev: false } })));
    withAssistant([]);
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByText("Sem dono");
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(assistantRequests).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: /Assistente/ }));
    await waitFor(() => expect(assistantRequests.length).toBeGreaterThan(0));
  });

  it("Revisar duplicatas seleciona só o que está carregado e avisa do resto", async () => {
    withLedger([semDono, ledger[1]]);
    withAssistant([{ kind: "duplicate", title: "Possível duplicata", detail: "2× x", transaction_ids: [21, 9001], suggestions: [] }]);
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByText("Sem dono");
    await screen.findByLabelText("1 alerta");
    await user.click(screen.getByRole("button", { name: /Assistente/ }));
    await user.click(within(screen.getByRole("dialog", { name: "Assistente" })).getByRole("button", { name: "Revisar" }));
    expect(await screen.findByText(/1 de 2 lançamentos deste alerta ainda não estão carregados/)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Selecionar Sem dono" })).toBeChecked();
  });

  it("recorte grande demais para o Assistente diz o tamanho e pede para estreitar os filtros", async () => {
    withLedger([semDono]);
    server.use(http.get("*/v1/transactions/assistant", () => HttpResponse.json({ detail: { code: "slice_too_large", message: "x", total: 25000, limit: 20000 } }, { status: 422 })));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByText("Sem dono");
    await user.click(screen.getByRole("button", { name: /Assistente/ }));
    const drawer = screen.getByRole("dialog", { name: "Assistente" });
    expect(await within(drawer).findByRole("alert")).toHaveTextContent("O recorte tem 25.000 lançamentos e o Assistente analisa até 20.000. Estreite os filtros.");
    expect(within(drawer).queryByText("Nada fora do comum no recorte.")).not.toBeInTheDocument();
  });

  it("no celular o Assistente é um aviso fixo na tela e abre como bottom sheet", async () => {
    withLedger([semDono, ledger[1]]);
    withAssistant([uncategorizedItem([21])]);
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    const user = userEvent.setup();
    await screen.findByText("Sem dono");
    const banner = await screen.findByRole("button", { name: /1 alerta para revisar/ });
    expect(banner).toHaveTextContent("1 item sem categoria");
    await user.click(banner);
    const sheet = screen.getByRole("dialog", { name: "Assistente" });
    expect(sheet.firstElementChild).toHaveStyle({ width: "100%", borderRadius: "18px 18px 0 0" });
    await user.click(within(sheet).getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog", { name: "Assistente" })).not.toBeInTheDocument();
    expect(banner).toHaveFocus();
  });

  it("no celular resume 2 ou mais alertas por tipo, sem repetir o título", async () => {
    withLedger([semDono]);
    const dup = (ids) => ({ kind: "duplicate", title: "Possível duplicata", detail: "2× x", transaction_ids: ids, suggestions: [] });
    withAssistant([dup([31, 32]), dup([33, 34]), uncategorizedItem([35, 36, 37])]);
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    await screen.findByText("Sem dono");
    const banner = await screen.findByRole("button", { name: /alertas para revisar/ });
    expect(banner).toHaveTextContent("2 possíveis duplicatas · 3 itens sem categoria");
    expect(banner.textContent.match(/Possível duplicata/g)).toBeNull();
  });

  it("no celular sem alertas o aviso continua visível, neutro, e abre o Assistente", async () => {
    withLedger([ledger[0]]);
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    const user = userEvent.setup();
    await screen.findByText(ledger[0].description);
    expect(screen.queryByText(/para revisar/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Assistente/ }));
    expect(screen.getByRole("dialog", { name: "Assistente" })).toBeInTheDocument();
  });

  it("no desktop o Assistente continua no cabeçalho e abre como gaveta lateral", async () => {
    withLedger([ledger[0]]);
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByText(ledger[0].description);
    const button = screen.getByRole("button", { name: /Assistente/ });
    expect(button.closest('[style*="position: fixed"]')).toBeNull();
    await user.click(button);
    expect(screen.getByRole("dialog", { name: "Assistente" }).firstElementChild).not.toHaveStyle({ width: "100%" });
  });

  it("no celular a barra de app concentra as ações e a busca ocupa a barra inteira ao abrir", async () => {
    withLedger([ledger[0]]);
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    const user = userEvent.setup();
    await screen.findByText(ledger[0].description);
    expect(screen.getByRole("heading", { name: "Lançamentos" })).toBeInTheDocument();
    for (const name of ["Voltar para o cartão", "Filtros", "Assistente", "Exportar"]) expect(screen.getByRole("button", { name })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Buscar lançamentos" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Buscar lançamentos" }));
    const input = screen.getByRole("textbox", { name: "Buscar lançamentos" });
    expect(input).toHaveFocus();
    expect(screen.queryByRole("heading", { name: "Lançamentos" })).not.toBeInTheDocument();
    await user.type(input, "amazon{Enter}");
    expect(screen.queryByRole("textbox", { name: "Buscar lançamentos" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Busca: amazon. Editar." })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Buscar lançamentos, busca ativa" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Busca: amazon. Editar." }));
    expect(screen.getByRole("textbox", { name: "Buscar lançamentos" })).toHaveValue("amazon");
    await user.click(screen.getByRole("button", { name: "Limpar texto" }));
    expect(screen.getByRole("textbox", { name: "Buscar lançamentos" })).toHaveValue("");
    await user.click(screen.getByRole("button", { name: "Fechar busca" }));
    expect(screen.queryByRole("button", { name: /^Busca:/ })).not.toBeInTheDocument();
  });

  it("no celular mostra a faixa de alerta junto da barra, só quando há alerta", async () => {
    withLedger([semDono, ledger[1]]);
    withAssistant([uncategorizedItem([21])]);
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    await screen.findByText("Sem dono");
    expect(await screen.findByRole("button", { name: "Assistente, 1 alerta" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "1 alerta para revisar" })).toHaveTextContent("1 item sem categoria");
  });

  it("no celular, enquanto carrega, não há faixa de alerta", async () => {
    server.use(http.get("*/v1/transactions", async () => { await new Promise((resolve) => setTimeout(resolve, 400)); return HttpResponse.json({ data: [], pagination: { total: 0, page: 1, limit: 50 } }); }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    expect(await screen.findByRole("button", { name: "Assistente" })).toBeInTheDocument();
    expect(screen.queryByText(/para revisar/)).not.toBeInTheDocument();
  });

  it("no celular a busca sem resultado diz o que foi buscado, só depois de aplicada, e oferece limpar", async () => {
    const searched = [];
    server.use(http.get("*/v1/transactions", ({ request }) => { searched.push(new URL(request.url).searchParams.get("description")); return HttpResponse.json({ data: [], pagination: { total: 0, page: 1, limit: 50 } }); }));
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Buscar lançamentos" }));
    await user.type(screen.getByRole("textbox", { name: "Buscar lançamentos" }), "xyz{Enter}");
    expect(screen.queryByText("Nada com “xyz”")).not.toBeInTheDocument();
    await waitFor(() => expect(searched).toContain("xyz"));
    expect(await screen.findByText("Nada com “xyz”")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpar busca" }));
    await waitFor(() => expect(screen.queryByText("Nada com “xyz”")).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /^Busca:/ })).not.toBeInTheDocument();
  });

  it("no celular o voltar do sistema fecha só o campo de busca e mantém o filtro; fechar pela UI não deixa entrada no histórico", async () => {
    withLedger([ledger[0]]);
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    const user = userEvent.setup();
    await screen.findByText(ledger[0].description);
    await user.click(screen.getByRole("button", { name: "Buscar lançamentos" }));
    await user.type(screen.getByRole("textbox", { name: "Buscar lançamentos" }), "amazon");
    expect(fakeHistory.depth).toBe(1);
    act(() => fakeHistory.back());
    expect(screen.queryByRole("textbox", { name: "Buscar lançamentos" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Busca: amazon. Editar." })).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
    expect(fakeHistory.depth).toBe(0);
    await user.click(screen.getByRole("button", { name: "Busca: amazon. Editar." }));
    expect(fakeHistory.depth).toBe(1);
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("textbox", { name: "Buscar lançamentos" })).not.toBeInTheDocument();
    expect(fakeHistory.depth).toBe(0);
  });

  it("abre a compra no Painel de Transação a partir do detalhe, com o rótulo certo para parcela e à vista", async () => {
    withLedger();
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Ver detalhes de Padaria" }));
    expect(screen.getByRole("button", { name: "↗ Abrir lançamento" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ver detalhes de Notebook" }));
    await user.click(screen.getByRole("button", { name: "↗ Abrir lançamento da compra" }));
    expect(screen.queryByRole("dialog", { name: "Detalhes do lançamento" })).not.toBeInTheDocument();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0][0].search({ fc_inv: "2026-10" })).toEqual({ fc_inv: "2026-10", fc_tx: "11", fc_modal: "edit-transaction" });
  });

  it("no celular o detalhe também abre o Painel de Transação, inclusive em todos os cartões", async () => {
    withLedger();
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /Notebook/ }));
    await user.click(screen.getByRole("button", { name: "↗ Abrir lançamento da compra" }));
    expect(navigate.mock.calls[0][0].search({}).fc_tx).toBe("11");
  });

  describe("ações rápidas de editar e excluir (mesmo fluxo de /transactions)", () => {
    const withDelete = (status = 204) => {
      const deleted = [];
      server.use(http.delete("*/v1/transactions/:id", ({ params, request }) => {
        deleted.push({ id: params.id, org: new URL(request.url).searchParams.get("organization_id") });
        return status === 204 ? new HttpResponse(null, { status: 204 }) : HttpResponse.json({ detail: "Falhou" }, { status });
      }));
      return deleted;
    };

    it("✎ da linha abre o Painel de Transação na edição", async () => {
      withLedger();
      render(<CardAllTransactionsPage organizationId={ORG_ID} />);
      await userEvent.setup().click(await screen.findByRole("button", { name: "Editar Padaria" }));
      expect(navigate).toHaveBeenCalledTimes(1);
      expect(navigate.mock.calls[0][0].search({})).toEqual({ fc_tx: "12", fc_modal: "edit-transaction" });
    });

    it("🗑 da linha pergunta no modal, com Cancelar em foco, e só exclui ao confirmar", async () => {
      withLedger();
      const deleted = withDelete();
      const invalidate = vi.fn();
      render(<CardAllTransactionsPage organizationId={ORG_ID} onTransactionsInvalidate={invalidate} />);
      const user = userEvent.setup();
      await user.click(await screen.findByRole("button", { name: "Excluir Padaria" }));
      const modal = screen.getByRole("alertdialog", { name: /Excluir esta transação\? Padaria/ });
      expect(within(modal).getByRole("button", { name: "Cancelar" })).toHaveFocus();
      expect(within(modal).getByText("Não há como desfazer.")).toBeInTheDocument();
      await user.click(within(modal).getByRole("button", { name: "Cancelar" }));
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      expect(deleted).toHaveLength(0);
      // O foco volta ao 🗑 que abriu a pergunta, não ao topo da página.
      expect(screen.getByRole("button", { name: "Excluir Padaria" })).toHaveFocus();

      await user.click(screen.getByRole("button", { name: "Excluir Padaria" }));
      await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "🗑 Excluir" }));
      await waitFor(() => expect(deleted).toEqual([{ id: "12", org: ORG_ID }]));
      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
      expect(invalidate).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Lançamento excluído.")).toBeInTheDocument();
    });

    it("parcela avisa que a compra inteira sai, com a contagem e o total", async () => {
      withLedger();
      withDelete();
      render(<CardAllTransactionsPage organizationId={ORG_ID} />);
      const user = userEvent.setup();
      await user.click(await screen.findByRole("button", { name: "Excluir Notebook" }));
      const modal = screen.getByRole("alertdialog", { name: /Excluir a compra parcelada\?/ });
      expect(within(modal).getByText(/Esta é a 3ª de 10 parcelas.*10 parcelas, cerca de R\$\s*1\.000,00 no total\./)).toBeInTheDocument();
      const before = requests.length;
      await user.click(within(modal).getByRole("button", { name: "🗑 Excluir" }));
      // Sem o token global, a própria tela relê a lista.
      await waitFor(() => expect(requests.length).toBeGreaterThan(before));
      expect(screen.getByText("Compra parcelada excluída.")).toBeInTheDocument();
    });

    it("um re-render da página não tira o foco do Excluir no meio da escolha", async () => {
      withLedger();
      const { rerender } = render(<CardAllTransactionsPage organizationId={ORG_ID} />);
      const user = userEvent.setup();
      await user.click(await screen.findByRole("button", { name: "Excluir Padaria" }));
      const confirm = within(screen.getByRole("alertdialog")).getByRole("button", { name: "🗑 Excluir" });
      await user.tab();
      expect(confirm).toHaveFocus();
      rerender(<CardAllTransactionsPage organizationId={ORG_ID} />);
      expect(confirm).toHaveFocus();
    });

    it("falha da API fecha a pergunta e diz o motivo, sem fingir que excluiu", async () => {
      withLedger();
      withDelete(404);
      const invalidate = vi.fn();
      render(<CardAllTransactionsPage organizationId={ORG_ID} onTransactionsInvalidate={invalidate} />);
      const user = userEvent.setup();
      await user.click(await screen.findByRole("button", { name: "Excluir Padaria" }));
      const before = requests.length;
      await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "🗑 Excluir" }));
      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
      // Já apagada em outro lugar (404): a lista é relida para não insistir numa linha velha.
      await waitFor(() => expect(requests.length).toBeGreaterThan(before));
      expect(invalidate).not.toHaveBeenCalled();
      expect(screen.queryByText("Lançamento excluído.")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Excluir Padaria" })).toBeInTheDocument();
    });

    it("no celular a pergunta é in-place no detalhe e fechar o detalhe cancela", async () => {
      withLedger();
      const deleted = withDelete();
      render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
      const user = userEvent.setup();
      await user.click(await screen.findByRole("button", { name: /Padaria/ }));
      const sheet = screen.getByRole("dialog", { name: "Detalhes do lançamento" });
      await user.click(within(sheet).getByRole("button", { name: "🗑 Excluir" }));
      expect(screen.queryByRole("alertdialog", { name: /Padaria/ })).not.toBeInTheDocument();
      const inline = within(sheet).getByRole("alertdialog", { name: "Excluir esta transação?" });
      expect(within(inline).getByRole("button", { name: "Cancelar" })).toHaveFocus();
      expect(within(sheet).queryByRole("button", { name: "🗑 Excluir" })).toBe(within(inline).getByRole("button", { name: "🗑 Excluir" }));
      await user.click(within(sheet).getByRole("button", { name: "Fechar detalhes" }));
      await user.click(screen.getByRole("button", { name: /Padaria/ }));
      expect(within(screen.getByRole("dialog", { name: "Detalhes do lançamento" })).queryByRole("alertdialog")).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "🗑 Excluir" }));
      await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "🗑 Excluir" }));
      await waitFor(() => expect(deleted.map((entry) => entry.id)).toEqual(["12"]));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Detalhes do lançamento" })).not.toBeInTheDocument());
    });
  });

  it("recarrega a lista e fecha o detalhe quando o Painel de Transação salva", async () => {
    withLedger();
    const { rerender } = render(<CardAllTransactionsPage organizationId={ORG_ID} transactionsRefreshToken={0} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Ver detalhes de Padaria" }));
    const before = requests.length;
    rerender(<CardAllTransactionsPage organizationId={ORG_ID} transactionsRefreshToken={1} />);
    await waitFor(() => expect(requests.length).toBeGreaterThan(before));
    expect(screen.queryByRole("dialog", { name: "Detalhes do lançamento" })).not.toBeInTheDocument();
  });

  it("ao abrir o Painel o foco não volta para a linha atrás dele; estorno ganha o rótulo próprio", async () => {
    withLedger([{ ...ledger[1], id: 13, description: "Estorno padaria", type: "refund", refund_of_transaction_id: 12 }, ledger[0]]);
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    const row = await screen.findByRole("button", { name: "Ver detalhes de Estorno padaria" });
    await user.click(row);
    await user.click(screen.getByRole("button", { name: "↗ Abrir lançamento do estorno" }));
    expect(row).not.toHaveFocus();
    expect(navigate.mock.calls[0][0].search({}).fc_modal).toBe("edit-transaction");
  });

  it("o token do Painel só recarrega quando muda, e limpa a seleção que ficou velha", async () => {
    withLedger();
    const { rerender } = render(<CardAllTransactionsPage organizationId={ORG_ID} transactionsRefreshToken={0} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("checkbox", { name: "Selecionar Padaria" }));
    expect(screen.getByText(/1 selecionado/)).toBeInTheDocument();
    const same = requests.length;
    rerender(<CardAllTransactionsPage organizationId={ORG_ID} transactionsRefreshToken={0} />);
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(requests.length).toBe(same);
    expect(screen.getByText(/1 selecionado/)).toBeInTheDocument();
    rerender(<CardAllTransactionsPage organizationId={ORG_ID} transactionsRefreshToken={1} />);
    await waitFor(() => expect(requests.length).toBeGreaterThan(same));
    await waitFor(() => expect(screen.queryByText(/1 selecionado/)).not.toBeInTheDocument());
  });

  describe("dias recolhíveis", () => {
    const days = [
      { id: 21, date: "2026-10-02", description: "Mercado dia 2", value: 40, value_currency: "BRL", type: "expense", status: "confirmed" },
      { id: 22, date: "2026-10-02", description: "Padaria dia 2", value: 20, value_currency: "BRL", type: "expense", status: "confirmed" },
      { id: 23, date: "2026-10-01", description: "Farmácia dia 1", value: 30, value_currency: "BRL", type: "expense", status: "confirmed" },
    ];
    const renderGrouped = async (props = {}) => {
      localStorage.setItem("fincla:transactions:list-prefs", JSON.stringify({ density: "padrao", grouped: true }));
      withLedger(days);
      render(<CardAllTransactionsPage organizationId={ORG_ID} {...props} />);
      await screen.findByText("Mercado dia 2");
    };
    afterEach(() => localStorage.removeItem("fincla:transactions:list-prefs"));

    it("recolhe e expande um dia pelo cabeçalho, mantendo o contador e o subtotal", async () => {
      await renderGrouped();
      const user = userEvent.setup();
      const header = screen.getByRole("button", { name: /2 itens/ });
      expect(header).toHaveAttribute("aria-expanded", "true");
      await user.click(header);
      expect(header).toHaveAttribute("aria-expanded", "false");
      expect(header).toHaveTextContent(/2 itens/);
      expect(header).toHaveTextContent(/60,00/);
      expect(screen.queryByText("Mercado dia 2")).not.toBeInTheDocument();
      expect(screen.getByText("Farmácia dia 1")).toBeInTheDocument();
      await user.click(header);
      expect(screen.getByText("Mercado dia 2")).toBeInTheDocument();
    });

    it("mostra quantos itens marcados ficaram escondidos num dia recolhido e mantém a seleção", async () => {
      await renderGrouped();
      const user = userEvent.setup();
      await user.click(screen.getByRole("checkbox", { name: "Selecionar Mercado dia 2" }));
      const header = screen.getByRole("button", { name: /2 itens/ });
      expect(header).not.toHaveTextContent(/selecionado/);
      await user.click(header);
      expect(header).toHaveTextContent("1 selecionado");
      expect(screen.getByText(/1 selecionado · .*1 em dias recolhidos/)).toBeInTheDocument();
      await user.click(header);
      expect(screen.queryByText(/em dias recolhidos/)).not.toBeInTheDocument();
    });

    it("no desktop o cabeçalho do dia gruda abaixo do cabeçalho de colunas, para o botão não ficar coberto", async () => {
      await renderGrouped();
      const header = screen.getByRole("button", { name: /2 itens/ });
      expect(header.style.top).toBe("30px");
    });

    it("recolhe e expande todos os dias pelo menu de agrupamento", async () => {
      await renderGrouped();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: /Agrupamento da lista/i }));
      await user.click(screen.getByRole("menuitem", { name: "Recolher todos os dias" }));
      expect(screen.queryByText("Mercado dia 2")).not.toBeInTheDocument();
      expect(screen.queryByText("Farmácia dia 1")).not.toBeInTheDocument();
      const headers = within(screen.getByRole("list")).getAllByRole("button");
      expect(headers.map((button) => button.getAttribute("aria-expanded"))).toEqual(["false", "false"]);
      await user.click(screen.getByRole("button", { name: /Agrupamento da lista/i }));
      await user.click(screen.getByRole("menuitem", { name: "Expandir todos os dias" }));
      expect(screen.getByText("Mercado dia 2")).toBeInTheDocument();
      expect(screen.getByText("Farmácia dia 1")).toBeInTheDocument();
    });

    it("com busca ativa a lista não recolhe: cabeçalho sem botão e tudo à vista", async () => {
      await renderGrouped();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: /2 itens/ }));
      await user.type(screen.getByRole("textbox", { name: /Buscar/ }), "dia");
      await waitFor(() => expect(screen.queryByRole("button", { name: /2 itens/ })).not.toBeInTheDocument());
      expect(screen.getByText("Mercado dia 2")).toBeInTheDocument();
    });

    it("filtrar volta todos os dias a expandidos", async () => {
      await renderGrouped();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: /2 itens/ }));
      expect(screen.queryByText("Mercado dia 2")).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: /Abrir filtros/ }));
      await user.click(screen.getByRole("button", { name: "Preset: Este mês" }));
      await waitFor(() => expect(screen.getByText("Mercado dia 2")).toBeInTheDocument());
    });

    it("com tudo recolhido a rolagem infinita pausa, e volta ao expandir", async () => {
      const observed = [];
      vi.stubGlobal("IntersectionObserver", class { constructor() { this.live = true; observed.push(this); } observe() {} disconnect() { this.live = false; } });
      localStorage.setItem("fincla:transactions:list-prefs", JSON.stringify({ density: "padrao", grouped: true }));
      server.use(http.get("*/v1/transactions", ({ request }) => {
        requests.push(new URL(request.url));
        return HttpResponse.json({ data: days, pagination: { total: 40, page: 1, limit: 30, pages: 2, has_next: true, has_prev: false } });
      }));
      render(<CardAllTransactionsPage organizationId={ORG_ID} />);
      await screen.findByText("Mercado dia 2");
      const user = userEvent.setup();
      expect(observed.some((observer) => observer.live)).toBe(true);
      await user.click(screen.getByRole("button", { name: /Agrupamento da lista/i }));
      await user.click(screen.getByRole("menuitem", { name: "Recolher todos os dias" }));
      expect(observed.some((observer) => observer.live)).toBe(false);
      await user.click(screen.getByRole("button", { name: /Agrupamento da lista/i }));
      await user.click(screen.getByRole("menuitem", { name: "Expandir todos os dias" }));
      expect(observed.some((observer) => observer.live)).toBe(true);
    });

    it("no celular o cabeçalho do dia é alvo de toque de 44px e recolhe", async () => {
      await renderGrouped({ isMobile: true });
      const header = screen.getByRole("button", { name: /2 itens/ });
      expect(header.style.minHeight).toBe("44px");
      expect(header.style.top).toBe("0px");
      await userEvent.setup().click(header);
      expect(screen.queryByText("Mercado dia 2")).not.toBeInTheDocument();
    });
  });

  /** O resumo da seleção (com `ids`) responde só os totais dos marcados; o da tela, o recorte inteiro. */
  const withSummaries = (seen) => server.use(http.get("*/v1/transactions/summary", ({ request }) => {
    const url = new URL(request.url);
    seen.push(url);
    const money = (amount) => ({ amount, currency: "BRL" });
    return url.searchParams.has("ids")
      ? HttpResponse.json({ total_transactions: 1, total_income: money("0.00"), total_expenses: money("20.00"), total_refunds: money("0.00"), balance: money("-20.00"), unsettled_count: 1 })
      : HttpResponse.json({ total_transactions: 2, total_income: money("0.00"), total_expenses: money("120.00"), total_refunds: money("0.00"), balance: money("-120.00"), unsettled_count: 2, breakdown: { by_category: [], by_month: [] } });
  }));

  it("Exportar seleção abre o painel no modo seleção: diz quantos, mostra os totais só dos marcados e o pedido leva os ids", async () => {
    withLedger();
    const summaries = [];
    withSummaries(summaries);
    const exports = [];
    server.use(http.get("*/v1/transactions/export", ({ request }) => {
      exports.push(new URL(request.url));
      return new HttpResponse("\uFEFF", { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="cartao-azul-7112-2026-11-16.csv"' } });
    }));
    const { created, names } = stubDownload();
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByText("Padaria");
    await user.click(screen.getByRole("checkbox", { name: "Selecionar Padaria" }));
    await user.click(screen.getByRole("button", { name: "Exportar seleção" }));
    const panel = await screen.findByRole("dialog", { name: "Exportar seleção" });
    expect(within(panel).getByRole("region", { name: "Lançamentos exportados" })).toHaveTextContent("1 lançamento selecionado");
    expect(within(panel).queryByRole("list", { name: "Filtros ativos" })).not.toBeInTheDocument();
    // Totais pelo MESMO resumo do servidor, pedido com os ids marcados (não a soma das linhas carregadas).
    const totals = await within(panel).findByTestId("export-totals");
    expect(totals).toHaveTextContent(/R\$\s*20,00/);
    expect(totals).not.toHaveTextContent(/120,00/);
    const selectionSummary = summaries.find((url) => url.searchParams.has("ids"));
    expect(selectionSummary.searchParams.getAll("ids")).toEqual(["12"]);
    expect(selectionSummary.searchParams.get("slice_currency")).toBe("true");
    expect(selectionSummary.searchParams.get("organization_id")).toBe(ORG_ID);
    await user.click(within(panel).getByRole("button", { name: "CSV" })); // este teste lê o CSV
    await user.click(within(panel).getByRole("button", { name: "Exportar CSV" }));
    await waitFor(() => expect(exports).toHaveLength(1));
    const asked = exports[0].searchParams;
    expect(asked.getAll("ids")).toEqual(["12"]);
    expect(asked.get("organization_id")).toBe(ORG_ID);
    expect(asked.getAll("filters_text")).toEqual([]);
    expect(asked.get("title")).toBe("Lançamentos · Azul •7112");
    expect(asked.get("file_prefix")).toBe("cartao-azul-7112");
    await waitFor(() => expect(created).toHaveLength(1));
    expect(names[0]).toBe("cartao-azul-7112-2026-11-16.csv");
  });

  it("Exportar (sem seleção) não leva ids e mostra os filtros da tela", async () => {
    withLedger();
    const summaries = [];
    withSummaries(summaries);
    const exports = [];
    server.use(http.get("*/v1/transactions/export", ({ request }) => { exports.push(new URL(request.url)); return new HttpResponse("x"); }));
    stubDownload();
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByText("Padaria");
    await user.click(screen.getByRole("checkbox", { name: "Selecionar Padaria" }));
    await user.click(screen.getByRole("button", { name: /^Exportar$/ }));
    const panel = await screen.findByRole("dialog", { name: "Exportar" });
    expect(within(panel).getByRole("list", { name: "Filtros ativos" })).toBeInTheDocument();
    expect(await within(panel).findByTestId("export-totals")).toHaveTextContent(/120,00/);
    await user.click(within(panel).getByRole("button", { name: "Exportar PDF" }));
    await waitFor(() => expect(exports).toHaveLength(1));
    expect(exports[0].searchParams.has("ids")).toBe(false);
    expect(exports[0].searchParams.get("credit_card_id")).toBe("7");
    expect(summaries.some((url) => url.searchParams.has("ids"))).toBe(false);
  });

  it("um lançamento marcado que sumiu (404) diz o motivo nos totais e não deixa exportar", async () => {
    withLedger();
    const gone = { detail: { error: "TRANSACTION_NOT_FOUND", message: "x", type: "not_found" } };
    server.use(
      http.get("*/v1/transactions/summary", ({ request }) => (new URL(request.url).searchParams.has("ids") ? HttpResponse.json(gone, { status: 404 }) : HttpResponse.json({ total_transactions: 2, breakdown: { by_category: [], by_month: [] } }))),
      http.get("*/v1/transactions/export", () => HttpResponse.json(gone, { status: 404 })),
    );
    stubDownload();
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await screen.findByText("Padaria");
    await user.click(screen.getByRole("checkbox", { name: "Selecionar Padaria" }));
    await user.click(screen.getByRole("button", { name: "Exportar seleção" }));
    const panel = await screen.findByRole("dialog", { name: "Exportar seleção" });
    const text = "Um ou mais lançamentos marcados não existem mais. Atualize a lista e selecione de novo.";
    expect(await within(panel).findByText(new RegExp(text))).toBeInTheDocument();
    expect(within(panel).getAllByRole("alert")).toHaveLength(1);
    // Sem os totais da seleção não há arquivo a pedir: o botão fica parado com o motivo à vista (G3-2-03).
    expect(within(panel).getByRole("button", { name: "Exportar PDF" })).toBeDisabled();
  });

  it("no celular a faixa de chips mostra que rola: seta e esmaecido só quando há mais chips, e a seta avança a faixa", async () => {
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    const scroller = await screen.findByTestId("chip-scroller");
    expect(screen.queryByRole("button", { name: "Ver mais filtros" })).not.toBeInTheDocument();
    Object.defineProperty(scroller, "scrollWidth", { configurable: true, value: 600 });
    Object.defineProperty(scroller, "clientWidth", { configurable: true, value: 200 });
    scroller.scrollBy = vi.fn();
    fireEvent.scroll(scroller);
    const arrow = await screen.findByRole("button", { name: "Ver mais filtros" });
    expect(scroller).toHaveAttribute("data-fade-right", "true");
    expect(scroller).toHaveAttribute("data-fade-left", "false");
    await userEvent.setup().click(arrow);
    expect(scroller.scrollBy).toHaveBeenCalledWith(expect.objectContaining({ left: expect.any(Number) }));
    scroller.scrollLeft = 400;
    fireEvent.scroll(scroller);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Ver mais filtros" })).not.toBeInTheDocument());
    expect(scroller).toHaveAttribute("data-fade-left", "true");
    await userEvent.setup().click(screen.getByRole("button", { name: "Ver filtros anteriores" }));
    expect(scroller.scrollBy).toHaveBeenLastCalledWith(expect.objectContaining({ left: expect.any(Number) }));
    expect(scroller.scrollBy.mock.lastCall[0].left).toBeLessThan(0);
  });

  it("o painel de exportar seleção guarda o que estava marcado ao abrir, mesmo que a lista recarregue por baixo", async () => {
    withLedger();
    const { rerender } = render(<CardAllTransactionsPage organizationId={ORG_ID} transactionsRefreshToken={0} />);
    const user = userEvent.setup();
    await screen.findByText("Padaria");
    await user.click(screen.getByRole("checkbox", { name: "Selecionar Padaria" }));
    await user.click(screen.getByRole("button", { name: "Exportar seleção" }));
    rerender(<CardAllTransactionsPage organizationId={ORG_ID} transactionsRefreshToken={1} />);
    await waitFor(() => expect(screen.queryByRole("checkbox", { name: "Selecionar Padaria", checked: true })).not.toBeInTheDocument());
    const dialog = screen.getByRole("dialog", { name: "Exportar seleção" });
    expect(dialog).toHaveTextContent("1 lançamento selecionado");
    expect(within(dialog).getByRole("button", { name: "Exportar PDF" })).toBeEnabled();
  });

  it("com a faceta Categoria aberta, o pedido de contagens ignora as categorias marcadas (OU, não E)", async () => {
    const facetRequests = [];
    server.use(
      http.get("*/v1/tags/catalog", () => HttpResponse.json({ categories: [{ id: "food", label: "Alimentação", system_key: "food", color: "#059669" }, { id: "health", label: "Saúde", system_key: "health", color: "#dc2626" }] })),
      http.get("*/v1/transactions/facets", ({ request }) => {
        facetRequests.push(new URL(request.url));
        return HttpResponse.json({ total: 2, category: [], type: [], tag: [], payment_method: [], settlement: null, recurring: null, value_bucket: [] });
      }),
    );
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Filtros" }));
    const sheet = screen.getByRole("dialog", { name: "Filtros dos lançamentos" });
    await user.click(within(sheet).getByRole("button", { name: /^Categoria:/ }));
    await waitFor(() => expect(facetRequests.length).toBeGreaterThan(0));
    await user.click(await within(sheet).findByRole("button", { name: "Alimentação" }));
    await waitFor(() => expect(requests.at(-1).searchParams.getAll("category").length).toBeGreaterThan(0));
    // Nenhum pedido de contagem, antes ou depois da marcação, leva a categoria com a faceta à vista.
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(facetRequests.some((url) => url.searchParams.has("category"))).toBe(false);
    // Voltando às facetas, a contagem das outras recupera o filtro de categoria.
    await user.click(within(sheet).getByRole("button", { name: "← Voltar" }));
    await waitFor(() => expect(facetRequests.at(-1).searchParams.getAll("category").length).toBeGreaterThan(0));
  });

  // Resposta que reproduz o backend: o `total` e a faceta `tag` carregam o filtro da própria faceta quando ele vai no pedido.
  const facetsLikeBackend = (facetRequests) => http.get("*/v1/transactions/facets", ({ request }) => {
    const url = new URL(request.url);
    facetRequests.push(url);
    const has = (key) => url.searchParams.has(key);
    return HttpResponse.json({
      total: has("settled") ? 0 : has("type") ? 28 : 31,
      category: [], type: [], payment_method: [], settlement: null, recurring: null, value_bucket: [],
      tag: [{ value: "health", label: "Saúde", count: has("category") ? 0 : 6 }],
    });
  });
  const categories = [{ id: "food", label: "Alimentação", system_key: "food", color: "#059669" }, { id: "health", label: "Saúde", system_key: "health", color: "#dc2626" }];

  describe.each([
    ["Categoria", "Alimentação", "category", "Saúde", "6"],
    ["Tipo", /^Despesa/, "type", /^Todos/, "31"],
    ["Situação", /^Pagas/, "settled", /^Todas/, "31"],
  ])("faceta %s à vista", (rail, option, param, probe, expected) => {
    const check = async (mobile) => {
      const facetRequests = [];
      server.use(http.get("*/v1/tags/catalog", () => HttpResponse.json({ categories })), facetsLikeBackend(facetRequests));
      render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile={mobile} />);
      const user = userEvent.setup();
      await user.click(await screen.findByRole("button", { name: mobile ? "Filtros" : "Abrir filtros" }));
      const scope = mobile ? within(screen.getByRole("dialog", { name: "Filtros dos lançamentos" })) : screen;
      await user.click(await scope.findByRole("button", { name: mobile ? new RegExp(`^${rail === "Situação" ? "Status" : rail}:`) : new RegExp(`^${rail}`) }));
      await user.click(await scope.findByRole("button", { name: option }));
      await waitFor(() => expect(requests.at(-1).searchParams.has(param)).toBe(true));
      // O que o usuário vê: o contador da opção de prova segue o total sem a seleção da própria faceta.
      await waitFor(() => expect(scope.getByRole("button", { name: probe })).toHaveTextContent(expected));
      expect(facetRequests.some((url) => url.searchParams.has(param))).toBe(false);
    };
    it("no desktop o contador ignora a seleção da própria faceta", () => check(false));
    it("no celular o contador ignora a seleção da própria faceta", () => check(true));
  });

  it("voltar a uma faceta com os mesmos filtros reaproveita as contagens, sem novo pedido nem números apagados", async () => {
    const facetRequests = [];
    server.use(http.get("*/v1/tags/catalog", () => HttpResponse.json({ categories })), facetsLikeBackend(facetRequests));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Abrir filtros" }));
    await user.click(await screen.findByRole("button", { name: /^Tipo/ }));
    await user.click(await screen.findByRole("button", { name: /^Despesa/ }));
    await waitFor(() => expect(requests.at(-1).searchParams.has("type")).toBe(true));
    await user.click(screen.getByRole("button", { name: /^Período/ }));
    await waitFor(() => expect(facetRequests.at(-1).searchParams.has("type")).toBe(true));
    const before = facetRequests.length;
    await user.click(screen.getByRole("button", { name: /^Tipo/ }));
    // Sem espera: os números da faceta já estão na tela (cache), e nenhum pedido novo saiu.
    expect(screen.getByRole("button", { name: /^Todos/ })).toHaveTextContent("31");
    expect(facetRequests).toHaveLength(before);
  });

  it("o recorte Estornos não é seleção da faceta Tipo e continua no pedido de contagens", async () => {
    const facetRequests = [];
    route.search = { fc_kind: "refund" };
    server.use(facetsLikeBackend(facetRequests));
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Abrir filtros" }));
    await user.click(await screen.findByRole("button", { name: /^Tipo/ }));
    await waitFor(() => expect(facetRequests.length).toBeGreaterThan(0));
    expect(facetRequests.at(-1).searchParams.get("type")).toBe("refund");
    route.search = {};
  });

  it("em todos os cartões o desktop avisa que as saídas por fatura valem para um cartão e o botão volta a este cartão", async () => {
    render(<CardAllTransactionsPage organizationId={ORG_ID} />);
    const user = userEvent.setup();
    expect(await screen.findByText("Mercado")).toBeInTheDocument();
    expect(screen.queryByText("As saídas por fatura valem para um cartão.")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Abrir filtros/ }));
    await user.click(screen.getByRole("button", { name: "Cartão" }));
    await user.click(screen.getByRole("button", { name: "Todos os cartões" }));
    expect(await screen.findByText("As saídas por fatura valem para um cartão.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ver só este cartão" }));
    await waitFor(() => expect(requests.at(-1).searchParams.has("credit_card_id")).toBe(true));
    expect(screen.queryByText("As saídas por fatura valem para um cartão.")).not.toBeInTheDocument();
    // O botão sumiu: o foco não pode cair no body.
    expect(document.body).not.toHaveFocus();
  });

  it("em todos os cartões o sheet de Resumo avisa e o botão fecha o sheet e volta a este cartão", async () => {
    render(<CardAllTransactionsPage organizationId={ORG_ID} isMobile />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Filtros" }));
    const filters = screen.getByRole("dialog", { name: "Filtros dos lançamentos" });
    await user.click(within(filters).getByRole("button", { name: /^Cartão: / }));
    await user.click(within(filters).getByRole("button", { name: /Todos os cartões/ }));
    await user.click(screen.getByRole("button", { name: "Fechar filtros" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Filtros dos lançamentos" })).not.toBeInTheDocument());
    await user.click(await screen.findByRole("button", { name: "Resumo e saídas do recorte" }));
    const sheet = screen.getByRole("dialog", { name: "Resumo e saídas do recorte" });
    expect(within(sheet).getByText("As saídas por fatura valem para um cartão.")).toBeInTheDocument();
    await user.click(within(sheet).getByRole("button", { name: "Ver só este cartão" }));
    expect(screen.queryByRole("dialog", { name: "Resumo e saídas do recorte" })).not.toBeInTheDocument();
    await waitFor(() => expect(requests.at(-1).searchParams.has("credit_card_id")).toBe(true));
  });

  it("celular com o topo nativo: a barra própria perde o voltar e o título (sobram as ações); o voltar do topo leva ao hub com o cartão", async () => {
    const user = userEvent.setup();
    render(<NativeTopShell config={mobileTopConfig(`/cards/${CARD_ID}/transactions`)} goTo={vi.fn()}><CardAllTransactionsPage organizationId={ORG_ID} isMobile /></NativeTopShell>);
    await screen.findByRole("button", { name: "Filtros" });
    expect(screen.queryByRole("button", { name: "Voltar para o cartão" })).toBeNull();
    // O título da tela continua no documento (leitor de tela), só que sem ocupar lugar: o do topo é o nome do cartão.
    const h1 = screen.getByRole("heading", { level: 1, name: "Lançamentos" });
    expect(h1.style.position).toBe("absolute");
    expect(h1.style.width).toBe("1px");
    expect(within(screen.getByTestId("mobile-top-bar")).getByText(/••\d{4}$/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Buscar lançamentos" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Exportar" })).toBeInTheDocument();
    await user.click(within(screen.getByTestId("mobile-top-bar")).getByRole("button", { name: /Cartões/ }));
    expect(navigate).toHaveBeenCalledWith({ to: "/cards", search: { view: "new", card: CARD_ID } });
  });

  it("celular com o topo nativo: no recorte 'Todos os cartões' o título do topo diz isso, não o nome de um cartão", async () => {
    const user = userEvent.setup();
    render(<NativeTopShell config={mobileTopConfig(`/cards/${CARD_ID}/transactions`)} goTo={vi.fn()}><CardAllTransactionsPage organizationId={ORG_ID} isMobile /></NativeTopShell>);
    await user.click(await screen.findByRole("button", { name: "Filtros" }));
    const sheet = screen.getByRole("dialog", { name: "Filtros dos lançamentos" });
    await user.click(within(sheet).getByRole("button", { name: /^Cartão: / }));
    await user.click(within(sheet).getByRole("button", { name: /Todos os cartões/ }));
    expect(within(screen.getByTestId("mobile-top-bar")).getByText("Todos os cartões")).toBeInTheDocument();
    expect(within(screen.getByTestId("mobile-top-bar")).queryByText(/••\d{4}$/)).toBeNull();
  });
});
