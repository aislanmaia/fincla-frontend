/** @vitest-environment jsdom */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { setupServer } from "msw/node";
import { DashboardPage } from "../DashboardPage.jsx";
import {
  FAKE_TODAY,
  defaultSummary,
  apiCategory,
  apiSeries,
  balanceSummary,
  dashboardApi,
} from "../../../test/fakeDashboardApi.js";

/**
 * A API é dublada pela rede (MSW) — o hook de dados e a página são os de verdade.
 * Os valores que a tela DERIVA (ritmo, categorias, débitos, moeda base) saem do código
 * de produção a partir do corpo das respostas, como nos testes do hub de cartões.
 * O relógio (só `Date`) fica em 15/04/2026 para o período padrão não depender de quando
 * a suíte roda.
 */
vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }) => <div data-testid="recharts-rc">{children}</div>,
  CartesianGrid: () => null,
  ComposedChart: ({ children, data }) => (
    <div data-testid="composed-chart" data-points={JSON.stringify(data ?? [])}>{children}</div>
  ),
  Line: () => null,
  ReferenceLine: () => null,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}));

const server = setupServer();
let api;

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(FAKE_TODAY);
  localStorage.clear();
  serve();
});

afterEach(() => {
  server.resetHandlers();
  cleanup();
  vi.useRealTimers();
});

/** Sobe a API com o baseline do arquivo + o que o teste muda. Cada teste parte do mesmo estado. */
function serve(overrides = {}) {
  api = dashboardApi(overrides);
  server.resetHandlers(...api.handlers);
  return api;
}

const baseProps = {
  onNav: vi.fn(),
  stateCtrl: { mounted: true, isMobile: false },
  dataMode: "live",
  organizationId: "org-rtl",
  onNewTx: vi.fn(),
};

/** Espera as respostas do período chegarem (o resumo deixa de ser "Carregando…"). */
async function loaded() {
  await waitFor(() => {
    expect(screen.queryByText("Carregando resumo…")).toBeNull();
    expect(screen.queryAllByTestId("dashboard-headline-saldo-conta").length).toBeGreaterThan(0);
  });
}

async function renderDash(props = {}) {
  const view = render(<DashboardPage {...baseProps} {...props} />);
  await loaded();
  return view;
}

describe("DashboardPage (RTL)", () => {
  it("renderiza Visão Geral com KPIs quando a API devolve o resumo", async () => {
    await renderDash();
    expect(screen.getByText("Geral")).toBeInTheDocument();
    expect(screen.getByText(/Receitas ·/)).toBeInTheDocument();
    expect(screen.getByTestId("dashboard-kpi-receitas")).toHaveTextContent("R$ 1.000,00");
    expect(screen.getByTestId("dashboard-kpi-despesas")).toHaveTextContent("R$ 400,00");
  });

  it("não mostra comparação falsa quando o avg não existe", async () => {
    serve({ categories: [apiCategory({ id: "c1", name: "Alimentação", total: 220 })] });
    await renderDash();
    const row = await screen.findByText("Alimentação");
    expect(row).toBeInTheDocument();
    expect(screen.getByText("R$ 220,00")).toBeInTheDocument();
    expect(screen.queryByText(/\+22%/)).not.toBeInTheDocument();
    expect(screen.queryByText("referência")).not.toBeInTheDocument();
  });

  it("com o período anterior, o card não desenha mais legenda nem comparativo por linha (decisão #373)", async () => {
    serve({
      categories: [apiCategory({ id: "c1", name: "Alimentação", total: 220 })],
      prevCategories: [apiCategory({ id: "c1", name: "Alimentação", total: 180 })],
    });
    await renderDash();
    const row = (await screen.findByText("Alimentação")).closest('[data-testid="where-row"]');
    expect(row).toHaveTextContent("R$ 220,00 · 100%");
    expect(row).not.toHaveTextContent("+22%");
    expect(screen.queryByText("referência")).not.toBeInTheDocument();
    expect(screen.queryByText("acima")).not.toBeInTheDocument();
  });
});

/**
 * O saldo em conta saiu do quarto KPI e virou o HEADLINE (opção D). O que estes
 * testes garantem não mudou — número real, pluralização, sinal do negativo, degradar
 * para "—" e independência das fontes — só o lugar onde a tela mostra isso.
 */
describe("DashboardPage — saldo em conta no headline (opção D)", () => {
  beforeEach(() => {
    serve({ balanceSummary: balanceSummary(329.91) });
  });

  it("mostra o saldo REAL das contas, não o resultado do período", async () => {
    await renderDash();
    const headline = screen.getByTestId("dashboard-headline-saldo-conta");
    expect(headline).toHaveTextContent("Saldo em conta");
    expect(headline).toHaveTextContent(/329,91/);
    // O resultado do período continua na tela, ao lado e menor, com o SEU número.
    const periodo = screen.getByTestId("dashboard-headline-resultado");
    expect(periodo).toHaveTextContent("Resultado do período");
    expect(periodo).toHaveTextContent(/600/);
    // E não pode herdar a cor do humor: saldo em conta é fato, não tem humor.
    expect(headline).not.toHaveTextContent(/ritmo/i);
  });

  it("a contagem do card não vem do resumo (que inclui as contas fora do total)", async () => {
    // A contagem certa vem da lista por conta (pré-buscada; ver
    // AccountBalancesBreakdown.rtl.test.jsx, que também cobre a pluralização).
    // Enquanto ela não chega, o card não afirma número nenhum.
    api.state.balanceSummary = balanceSummary(329.91, { account_count: 3 });
    await renderDash();
    const headline = screen.getByTestId("dashboard-headline-saldo-conta");
    expect(headline).toHaveTextContent("ver contas");
    expect(headline).not.toHaveTextContent("3 contas");
  });

  it("saldo negativo mostra o sinal — não pode parecer positivo", async () => {
    api.state.balanceSummary = balanceSummary(-1500);
    await renderDash();
    const card = screen.getByTestId("dashboard-headline-saldo-conta");
    // fmtAbs sozinho renderizaria "R$ 1.500,00", idêntico a um saldo positivo,
    // com a cor da seta como única pista. Conta no vermelho não pode mentir.
    expect(card).toHaveTextContent("−R$ 1.500,00");
    expect(card).toHaveTextContent(/negativa/);
  });

  it("degrada para '—' quando o saldo não vem — zero seria uma mentira plausível", async () => {
    api.state.balanceSummary = null;
    await renderDash();
    const card = screen.getByTestId("dashboard-headline-saldo-conta");
    expect(card).toHaveTextContent("—");
    expect(card).toHaveTextContent("Dados indisponíveis");
  });

  it("aparece mesmo quando o período não tem movimento (fontes independentes)", async () => {
    // O saldo vem de outro endpoint: sem receita nem despesa no período ele continua
    // sendo o único número que a tela tem. (Com o resumo FORA DO AR o hook também zera
    // o saldo — esse estado combinado não existe pela rede; o cartão que o trata está
    // coberto pelo ramo "sem movimento" abaixo, que usa o mesmo componente.)
    serve({
      summary: { ...defaultSummary(), total_income: 0, total_expenses: 0, balance: 0, total_transactions: 0 },
      balanceSummary: balanceSummary(329.91),
    });
    await renderDash();
    expect(screen.getByTestId("dashboard-headline-saldo-conta")).toHaveTextContent(/329,91/);
    expect(screen.getByText(/Nenhum lançamento neste mês/)).toBeInTheDocument();
  });

  it("com o resumo fora do ar, o aviso aparece e o saldo não é inventado", async () => {
    api.state.summary = null;
    render(<DashboardPage {...baseProps} />);
    // O resumo tenta de novo antes de desistir; só depois a tela assume o estado de falha.
    await screen.findByText("Dados do mês indisponíveis", {}, { timeout: 8000 });
    expect(screen.queryByTestId("dashboard-headline-saldo-conta")).toBeNull();
  }, 15000);
});

/**
 * A barra de composição somava o que não podia ser somado.
 *
 * A versão antiga desenhava `Gasto + Comprometido + Sobra` e imprimia o total. Como
 * `Sobra` é `receitas − Gasto` por definição, aquele total era SEMPRE
 * `receitas + Comprometido` — numa org medida em produção, R$ 23.813,06 contra
 * R$ 19.685,42 de receita. E o `Comprometido` vinha de `recurring_in_period`, que o
 * backend documenta como projeção do intervalo inteiro: as recorrências já pagas
 * estavam dentro do `Gasto` e as futuras dentro da `Sobra`, contadas duas vezes e
 * desenhadas como terceira fatia. Todas as larguras saíam comprimidas.
 */
describe("DashboardPage — barra de composição é partição das receitas", () => {
  const projecao = [
    { series_id: "s1", date: "2026-04-20", value: 150, type: "expense", description: "Internet", category: "casa" },
    { series_id: "s2", date: "2026-04-28", value: 50, type: "expense", description: "Streaming", category: "lazer" },
  ];

  it("as três fatias somam exatamente as receitas do período", async () => {
    api.state.projection = projecao;
    await renderDash({ organizationId: "org-bar" });

    // Gasto 400 + Comprometido a vencer 200 + Sobra 400 = 1000 = receitas.
    const comprometido = await screen.findByTestId("dashboard-composicao-comprometido");
    expect(comprometido).toHaveTextContent("R$ 200,00");
    const barra = screen.getByTestId("dashboard-composicao");
    expect(within(barra).getByTestId("dashboard-composicao-total")).toHaveTextContent("R$ 1.000,00");
    expect(within(barra).getByText("Sobra depois das recorrências")).toBeTruthy();
    // A ordem da legenda é a das fatias da barra: gasto, comprometido, sobra.
    const legenda = screen.getByTestId("dashboard-composicao-legenda");
    expect(Array.from(legenda.children).map((f) => f.textContent.replace(/ /g, " "))).toEqual([
      "GastoR$ 400,00",
      "Comprometido a vencerR$ 200,00",
      "Sobra depois das recorrênciasR$ 400,00",
    ]);
  });

  it("sem a projeção, a fatia do meio não existe e o rótulo não promete o que não sabe", async () => {
    api.state.projection = null; // endpoint fora do ar
    await renderDash({ organizationId: "org-bar" });
    // Espera a projeção falhar de fato antes de afirmar o que ela NÃO mostra.
    await waitFor(() => expect(api.calls.projection).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 20));

    const barra = screen.getByTestId("dashboard-composicao");
    expect(within(barra).queryByTestId("dashboard-composicao-comprometido")).toBeNull();
    // Nem a barra nem o KPI podem prometer "depois das recorrências" sem saber quais são.
    expect(screen.queryByText("Sobra depois das recorrências")).toBeNull();
    expect(within(barra).getByText("Sobra do período")).toBeTruthy();
  });

  it("recarga depois de uma transação (#264) não troca a projeção conhecida por 'indisponível' nem pisca", async () => {
    api.state.projection = projecao;
    const props = { ...baseProps, organizationId: "org-bar" };
    const { rerender } = render(<DashboardPage {...props} transactionsRefreshToken={0} />);
    await loaded();
    expect(await screen.findByTestId("dashboard-composicao-comprometido")).toHaveTextContent("R$ 200,00");

    const before = api.calls.projection;
    api.state.projection = null; // a RECARGA falha
    rerender(<DashboardPage {...props} transactionsRefreshToken={1} />);
    await waitFor(() => expect(api.calls.projection).toBeGreaterThan(before));
    await new Promise((r) => setTimeout(r, 20));

    // Os números que já sabíamos continuam: nem some a fatia, nem vira "Sobra do período".
    expect(screen.getByTestId("dashboard-composicao-comprometido")).toHaveTextContent("R$ 200,00");
    expect(within(screen.getByTestId("dashboard-composicao")).getByText("Sobra depois das recorrências")).toBeTruthy();
  });
});

/**
 * O conselho do Insight recomendava gastar dinheiro que não existe.
 *
 * `dailyBudget` era `balance / diasRestantes`, e `balance` é receitas − despesas do
 * período: competência, não caixa. Medido em produção: "mantenha R$ 625/dia pelos
 * próximos 16 dias" — R$ 10.000 — com R$ 315,57 na conta, porque o caixa já tinha ido
 * no pagamento da fatura. Não era otimista: era impossível de seguir.
 */
describe("DashboardPage — valor/dia é limitado pelo caixa", () => {
  /** Do dia de hoje (15/04) até o fim do mês: 16 dias. */
  const DIAS_RESTANTES = 16;
  const brl = (v) =>
    `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const insightText = () => screen.getByTestId("dashboard-insight-quantias").parentElement.textContent;

  it("usa o caixa quando ele é menor que a sobra do ciclo", async () => {
    // Sobra do ciclo = 600, caixa = 30 → o teto tem de sair do caixa.
    // Afirmar o VALOR, não uma negativa: `not.toMatch(/R$ 600/)` passaria igual se o
    // teto por caixa fosse removido, porque a fórmula antiga (600/dias) também nunca
    // imprime "600" fora do último dia do período.
    serve({ balanceSummary: balanceSummary(30) });
    await renderDash({ organizationId: "org-cash" });
    expect(insightText()).toContain(`${brl(Math.round(30 / DIAS_RESTANTES))}/dia`);
  });

  it("sem saber o caixa, não inventa um teto — cai no ciclo, não em zero", async () => {
    serve({ balanceSummary: null });
    await renderDash({ organizationId: "org-cash" });
    // A asserção anterior era `not.toMatch(/R$ 0\/dia/)`, que NUNCA casa: `fmtAbs`
    // sempre emite duas casas ("R$ 0,00/dia"). Passava com qualquer implementação.
    expect(insightText()).toContain(`${brl(Math.round(600 / DIAS_RESTANTES))}/dia`);
    expect(insightText()).not.toMatch(/Sem caixa disponível/i);
  });

  it("resultado negativo com caixa cheio NÃO diz 'sem caixa'", async () => {
    // A guarda amarrada a `dailyBudget <= 0` fazia qualquer período negativo afirmar
    // falta de caixa — inclusive com R$ 50.000 na conta, e inclusive com o endpoint
    // de saldo fora do ar, contradizendo o próprio invariante da página.
    serve({
      summary: { ...defaultSummary(), total_expenses: 2200, balance: -1200 },
      balanceSummary: balanceSummary(50000),
    });
    await renderDash({ organizationId: "org-cash" });
    expect(insightText()).not.toMatch(/Sem caixa disponível/i);
  });
});

/**
 * O Insight mostrava a DIFERENÇA em corpo 26 — "R$ 544 à frente" — uma grandeza que
 * não está em conta nenhuma. E o mesmo número aparecia três vezes na tela com três
 * nomes diferentes, como se fossem três medidas distintas.
 */
describe("DashboardPage — Insight mostra as duas quantias", () => {
  it("mostra gasto e ritmo linear, não a diferença entre eles", async () => {
    await renderDash({ organizationId: "org-insight" });
    const quantias = screen.getByTestId("dashboard-insight-quantias");
    expect(quantias).toHaveTextContent("R$ 400,00"); // despesas reais
    expect(quantias).toHaveTextContent("gastos no período");
    expect(quantias).toHaveTextContent("seria o ritmo linear da receita");
    // A frase antiga prometia uma régua que a tela nunca definia.
    expect(quantias).not.toHaveTextContent(/ritmo esperado/i);
    expect(quantias).not.toHaveTextContent(/à frente/i);
  });

  it("resultado negativo mostra o sinal — a cor do humor mede ritmo, não sinal", async () => {
    // Na `main` o sinal sobrevivia no KPI "Saldo do período" (seta vermelha). Ao subir
    // o número para o headline esta PR removeu aquele KPI, e `fmtAbs` aplica Math.abs:
    // −1.200 renderizava idêntico a +1.200.
    serve({ summary: { ...defaultSummary(), total_expenses: 2200, balance: -1200 } });
    await renderDash({ organizationId: "org-neg" });
    expect(screen.getByTestId("dashboard-headline-resultado")).toHaveTextContent("−R$ 1.200,00");
  });

  it("os botões navegam — antes eram cursor:pointer sem onClick", async () => {
    const onNav = vi.fn();
    await renderDash({ onNav, organizationId: "org-cta" });
    const botao = screen.getByRole("button", { name: /Simular uma compra|Simular impacto|Ver projeção|O que posso cortar|Revisão urgente/ });
    botao.click();
    // A validade do destino é garantida em `moodActions.test.js`, contra os mesmos
    // predicados que `navTo` usa — aqui basta provar que o clique chega ao despachante
    // com a sub-área junto, que é o que o mock desta suíte consegue observar.
    expect(onNav).toHaveBeenCalledTimes(1);
    const [alvo, opts] = onNav.mock.calls[0];
    expect(typeof alvo).toBe("string");
    if (alvo === "planning") expect(opts?.area).toBeTruthy();
  });
});

/**
 * Dois falsos-negativos que sobreviveram à primeira correção do clamp: o número que
 * o KPI imprime e a frase que o Insight escreve quando não há caixa.
 */
describe("DashboardPage — o que sobra pode ser negativo, e sem caixa não há folga", () => {
  it("compromissos maiores que a sobra dão número negativo, não zero", async () => {
    // Sobra do ciclo 600, recorrências a vencer 3.000 → a verdade é −2.400.
    // O clamp existe para a largura da fatia; imprimi-lo aqui diria "R$ 0,00" e
    // esconderia exatamente o que o usuário precisa saber.
    api.state.projection = [
      { series_id: "s1", date: "2026-04-25", value: 3000, type: "expense", description: "Fatura", category: "cartao" },
    ];
    await renderDash({ organizationId: "org-neg-sobra" });
    await waitFor(() => expect(screen.getByTestId("dashboard-kpi-sobra")).toHaveTextContent("−R$ 2.400,00"));
  });

  it("sem caixa, o Insight não promete folga", async () => {
    serve({ balanceSummary: balanceSummary(0) });
    await renderDash({ organizationId: "org-sem-caixa" });
    // A frase da faixa `serene` diria "você pode gastar até R$ 0,00/dia com folga"
    // logo abaixo de "Suas finanças respiram bem hoje".
    const insight = screen.getByTestId("dashboard-insight-quantias").parentElement;
    expect(insight.textContent).not.toMatch(/com folga/i);
    expect(insight.textContent).toMatch(/Sem caixa disponível/i);
  });
});

/**
 * O sintoma que abriu a #88 — "Total · próx. 14 dias" imprimindo R$ NaN — não tinha
 * teste de renderização em lugar nenhum: o fixture fixava `upcomingDebits: []`, e a
 * soma dava zero com ou sem a correção. Uma revisão provou por mutação que reverter
 * o `reduce` mantinha tudo verde.
 *
 * Este caso alimenta os débitos com `value` em STRING, que é como a API entrega
 * (`Decimal`), e prova que o total sai somado — não concatenado.
 */
describe("DashboardPage — Total dos Próximos Débitos", () => {
  it("soma os valores em vez de concatenar", async () => {
    serve({
      recurringSeries: [
        apiSeries({ id: "d1", description: "Internet", value: "120.00", next_occurrence: "2026-04-20", category: "Serviços" }),
        apiSeries({ id: "d2", description: "Energia", value: "310.50", next_occurrence: "2026-04-22", category: "Moradia" }),
      ],
    });
    await renderDash({ organizationId: "org-debitos" });
    const total = (await screen.findByText(/Total · próx\. 14 dias/i)).parentElement;
    await waitFor(() => expect(total.textContent).toContain("R$ 430,50"));
    expect(total.textContent).not.toMatch(/NaN/);
    // Os dois débitos aparecem, o mais próximo em destaque (ordem por data).
    const card = total.parentElement;
    expect(card.textContent.indexOf("Internet")).toBeLessThan(card.textContent.indexOf("Energia"));
    expect(card).toHaveTextContent("R$ 120,00");
    expect(card).toHaveTextContent("R$ 310,50");
  });
});

/**
 * Issue #87 — no Poco X7 Pro (e telas estreitas em geral) o card de saldo/resultado
 * e o card de Insight estouravam a largura da tela, forçando scroll horizontal na
 * página — proibido pelo shell (CLAUDE.md). As linhas flex culpadas tinham vários
 * elementos (badge + saudação + chip da régua; número + rótulo comprido) sem
 * `flexWrap`, então cresciam além do container em vez de quebrar linha.
  });
});

/**
 * Issue #87 — a revisão adversarial mediu o layout de verdade (Chromium headless,
 * 360-412px de viewport, com fonte e padding reais) e apontou que o estouro
 * horizontal no mobile vinha da LEGENDA DA COMPOSIÇÃO (bolinha + rótulo + valor de
 * cada fatia, logo abaixo da barrinha "Gastos e compromissos do período"): sem
 * `flexWrap`, o `min-content` dessa linha (3 fatias, rótulo "Sobra depois das
 * recorrências") passa de 380px contra ~330-360px disponíveis. Como o card mora
 * numa coluna de grid `1fr` no mobile, o mínimo automático da coluna é o
 * `min-content` dos filhos — então o CARD INTEIRO travava nessa largura e o
 * scroller (`overflowX: hidden`) do shell cortava o valor da última fatia.
 *
 * As três linhas tocadas na primeira versão desta correção (selo de humor + chip
 * da régua; as duas quantias do Insight) NÃO estouravam — só se espremiam. O
 * `flexWrap` nelas foi mantido por legibilidade, mas não fecha a #87 sozinho.
 *
 * `getComputedStyle` em jsdom não faz layout: ele só relê o `style` inline que o
 * próprio componente escreveu, então nenhum estouro real é observável ali — um
 * filho com `minWidth: 900px` passa despercebido. Por isso a prova aqui é uma
 * varredura do CÓDIGO-FONTE (mesmo padrão de `src/ui/__tests__/appShell.test.js`
 * para `vh`): garante que o `flexWrap: "wrap"` está de fato escrito na linha da
 * legenda, e falha se alguém reverter o fix.
 */
describe("DashboardPage — issue #87: sem estouro horizontal no mobile", () => {
  // As seções da Visão Geral vivem em arquivos próprios (#368).
  const sectionSource = (file) =>
    fs.readFileSync(path.resolve(__dirname, "../../features/dashboard", file), "utf8");
  const mainCardSource = sectionSource("MainCard.jsx");
  const insightCardSource = sectionSource("InsightCard.jsx");

  async function renderMobile(overrides) {
    if (overrides) serve(overrides);
    return renderDash({ stateCtrl: { mounted: true, isMobile: true }, organizationId: "org-mobile-87" });
  }

  it("a legenda da composição (causa real do estouro) tem flexWrap no código-fonte", () => {
    const trecho = mainCardSource.match(/data-testid="dashboard-composicao-legenda"[\s\S]{0,200}/)?.[0];
    expect(trecho).toBeTruthy();
    expect(trecho).toMatch(/flexWrap:\s*"wrap"/);
  });

  it("a legenda da composição renderiza como o container marcado, com as fatias dentro", async () => {
    await renderMobile();
    const legenda = screen.getByTestId("dashboard-composicao-legenda");
    expect(legenda.children.length).toBeGreaterThanOrEqual(2);
    expect(legenda).toHaveTextContent("Gasto");
    expect(legenda).toHaveTextContent(/R\$/);
  });

  it("a linha do selo de humor + chip da régua também tem flexWrap no código-fonte (espremia, não estourava)", () => {
    const trecho = mainCardSource.match(/data-testid="dashboard-regua-ritmo"[\s\S]{0,400}/)?.[0];
    // A régua é filha da linha; procuramos o `flexWrap` no bloco da linha-mãe,
    // que abre pouco antes do testid da régua no JSX.
    const inicioLinha = mainCardSource.indexOf('alignItems: "center", gap: 8, marginBottom: 12');
    expect(inicioLinha).toBeGreaterThan(-1);
    const blocoLinha = mainCardSource.slice(inicioLinha, inicioLinha + 300);
    expect(blocoLinha).toMatch(/flexWrap:\s*"wrap"/);
    expect(trecho).toBeTruthy(); // confirma que a régua realmente vive nessa área do arquivo
  });

  it("as duas linhas de quantia do Insight também têm flexWrap no código-fonte", () => {
    const bloco = insightCardSource.match(/data-testid="dashboard-insight-quantias"[\s\S]{0,700}/)?.[0];
    expect(bloco).toBeTruthy();
    const ocorrencias = bloco.match(/flexWrap:\s*"wrap"/g) ?? [];
    expect(ocorrencias.length).toBeGreaterThanOrEqual(2);
  });

  it("o filete vertical entre saldo e resultado não sobra sozinho quando as colunas quebram", async () => {
    await renderMobile();
    const saldo = screen.getByTestId("dashboard-headline-saldo-conta");
    const resultado = screen.getByTestId("dashboard-headline-resultado");
    // No mobile as duas colunas ficam lado a lado do filete: se ele sobrevivesse,
    // apareceria como um terceiro irmão entre elas.
    expect(saldo.parentElement).toBe(resultado.parentElement);
    const irmaos = Array.from(saldo.parentElement.children);
    expect(irmaos.indexOf(saldo) + 1).toBe(irmaos.indexOf(resultado));
  });
});

describe("DashboardPage — humor antes de a receita do mês entrar", () => {
  // Caso real (conta demo saudável, 02/11): salário cai no dia 5, renda declarada
  // R$ 9.200, R$ 157,60 gastos em 2 dias. A régua era max(receita, despesa) — com
  // receita zero ela virava a própria despesa, 100% "gasto" no dia 2: "Crítico".
  // O período padrão da tela é "Este mês"; o relógio fica em 02/11/2026 para que
  // "contém hoje" e o tamanho do mês não dependam de quando a suíte roda.
  beforeEach(() => {
    vi.setSystemTime(new Date(2026, 10, 2, 10, 0, 0));
  });

  const noIncome = { total_income: 0, total_expenses: 157.6, balance: -157.6, total_transactions: 3 };
  const renderAt = async (summary, declaredMonthlyIncome) => {
    serve({ summary: { ...defaultSummary(), ...summary } });
    await renderDash({ organizationId: "org-no-income-yet", declaredMonthlyIncome });
  };
  const chartPoints = () => JSON.parse(screen.getByTestId("composed-chart").dataset.points);

  it("sem receita ainda, mede contra a renda declarada — não é situação crítica", async () => {
    await renderAt(noIncome, 9200);
    expect(screen.queryByText("Crítico")).not.toBeInTheDocument();
    expect(screen.getByText("Sereno")).toBeInTheDocument();
    const quantias = screen.getByTestId("dashboard-insight-quantias");
    expect(quantias).toHaveTextContent("seria o ritmo linear da renda declarada");
    expect(quantias).not.toHaveTextContent("R$ 0,00");
    expect(screen.getByTestId("dashboard-regua-ritmo")).toHaveTextContent("da renda declarada");
    // A projeção desenhada usa a mesma régua do selo: termina na renda declarada.
    expect(chartPoints().at(-1).proj).toBe(9200);
    // O teto por dia sai da mesma régua: (9.200 − 157,60) / 29 dias restantes.
    // Com o resultado do período (−157,60) o "Sereno" diria "R$ 0,00/dia".
    expect(screen.getByText(/R\$ 312,00\/dia/)).toBeInTheDocument();
  });

  it("durante um carregamento a renda declarada não se mistura com totais velhos", async () => {
    await renderAt(noIncome, 9200);
    expect(screen.getByTestId("dashboard-regua-ritmo")).toHaveTextContent("da renda declarada");

    // Recarga: o resumo anterior segue na tela enquanto o novo não chega, e a renda
    // declarada (do período novo) não pode ser aplicada aos totais do velho.
    api.state.delayMs = 400;
    cleanup();
    const view = render(<DashboardPage {...baseProps} organizationId="org-no-income-yet" declaredMonthlyIncome={9200} transactionsRefreshToken={0} />);
    await loaded();
    view.rerender(<DashboardPage {...baseProps} organizationId="org-no-income-yet" declaredMonthlyIncome={9200} transactionsRefreshToken={1} />);
    expect(screen.queryByText(/da renda declarada/)).not.toBeInTheDocument();
    // Quando a resposta chega, a régua declarada volta.
    await waitFor(() =>
      expect(screen.getByTestId("dashboard-regua-ritmo")).toHaveTextContent("da renda declarada"),
    );
  });

  it("sem renda declarada, o gráfico é o do hook, intocado", async () => {
    await renderAt(noIncome, null);
    // Sem a renda declarada o teto da projeção é o da própria despesa (a maior das duas
    // quantias do período) — e não os 9.200 da renda declarada.
    const points = chartPoints();
    expect(points).toHaveLength(30);
    expect(points.at(-1).proj).toBe(158);
    expect(points[0].proj).toBeLessThan(10);
  });

  it("totais desconhecidos: a renda declarada não entra na régua", async () => {
    // Multi-moeda sem cotação manda `null`. A régua declarada não pode transformar
    // "não sabemos" em "0% da renda declarada". (O humor com totais nulos já era
    // impreciso antes deste PR — issue à parte.)
    await renderAt({ total_income: null, total_expenses: null, balance: null }, 9200);
    expect(screen.queryByText(/da renda declarada/)).not.toBeInTheDocument();
  });

  it("um Pix pequeno não derruba a régua de volta (sem degrau)", async () => {
    await renderAt({ ...noIncome, total_income: 10, balance: -147.6 }, 9200);
    expect(screen.getByText("Sereno")).toBeInTheDocument();
  });

  it("sem renda declarada, nada muda", async () => {
    await renderAt(noIncome, null);
    expect(screen.getByText("Crítico")).toBeInTheDocument();
  });

  it("gastar acima da renda declarada continua crítico", async () => {
    await renderAt({ ...noIncome, total_expenses: 6000, balance: -6000 }, 9200);
    expect(screen.getByText("Crítico")).toBeInTheDocument();
  });

  it("quando a receita real passa a declarada, a régua volta a ser a receita", async () => {
    // Recebeu 1.000, gastou 2.000; declarou 500: o declarado não pode suavizar nada.
    await renderAt({ total_income: 1000, total_expenses: 2000, balance: -1000 }, 500);
    expect(screen.getByText("Crítico")).toBeInTheDocument();
    expect(screen.getByTestId("dashboard-regua-ritmo")).toHaveTextContent("da receita gasta");
  });
});

describe("DashboardPage — recarrega a projeção de recorrências depois de uma transação (#264)", () => {
  it("o token de transação salva relê a projeção", async () => {
    api.state.projection = [];
    const props = { ...baseProps, organizationId: "org-refresh" };
    const { rerender } = render(<DashboardPage {...props} transactionsRefreshToken={0} />);
    await waitFor(() => expect(api.calls.projection).toBeGreaterThan(0));
    const before = api.calls.projection;
    rerender(<DashboardPage {...props} transactionsRefreshToken={1} />);
    await waitFor(() => expect(api.calls.projection).toBeGreaterThan(before));
  });
});

describe("DashboardPage — 'em N contas' é o controle do saldo por conta", () => {
  it("o texto do card de saldo vira um botão que expande no desktop", async () => {
    serve({ balanceSummary: balanceSummary(1500, { account_count: 2 }) });
    await renderDash({ organizationId: "org-contas" });
    const headline = screen.getAllByTestId("dashboard-headline-saldo-conta")[0];
    const toggle = within(headline).getByRole("button", { name: "ver contas" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(headline).toHaveTextContent("dinheiro disponível hoje · ver contas");
  });

  it("sem total (moedas sem cotação) o controle das contas continua lá", async () => {
    serve({ balanceSummary: balanceSummary(null, { account_count: 2 }) });
    await renderDash({ organizationId: "org-sem-cotacao" });
    const headline = screen.getAllByTestId("dashboard-headline-saldo-conta")[0];
    expect(within(headline).getByRole("button", { name: "ver contas" })).toBeInTheDocument();
  });

  it("no desktop a lista expande ABAIXO da linha saldo/resultado, não dentro da coluna do saldo", async () => {
    serve({ balanceSummary: balanceSummary(1500, { account_count: 2 }) });
    await renderDash({ organizationId: "org-slot" });
    const headline = screen.getAllByTestId("dashboard-headline-saldo-conta")[0];
    fireEvent.click(within(headline).getByRole("button", { name: "ver contas" }));
    const panel = await screen.findByTestId("account-balances-inline");
    expect(headline.contains(panel)).toBe(false);
    expect(screen.getByTestId("dashboard-balances-slot").contains(panel)).toBe(true);
  });
});
