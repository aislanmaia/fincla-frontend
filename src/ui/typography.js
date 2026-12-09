/** Estilos de fonte base (Geist + Instrument Serif) */
export const G = { fontFamily: "'Geist', 'DM Sans', system-ui, sans-serif" };
export const S = { fontFamily: "'Instrument Serif', Georgia, serif", fontStyle: "italic" };
export const NUM = { fontVariantNumeric: "tabular-nums" };

/**
 * Estilo ÚNICO de valores em dinheiro: Geist com algarismos tabulares (colunas e
 * somas alinham). Serifa só no título da página; nada de mono em valor.
 * Peso e tamanho ficam por conta de quem usa: `{ ...MONEY, fontSize: 20, fontWeight: 700 }`.
 */
export const MONEY = { ...G, ...NUM };

const base = { ...G, ...NUM };
const text = (fontSize, fontWeight, lineHeight, extra = {}) => ({ ...base, fontSize, fontWeight, lineHeight, ...extra });
const caps = (ls) => ({ letterSpacing: ls, textTransform: "uppercase" });

/**
 * Escala de dinheiro da Visão Geral (ESCALA.md E9). Todos Geist 600 tabular.
 * hero = Saldo total; kpi = Entrou/Saiu/Resultado; figure = figura da gaveta; row = valor em linha de lista.
 */
export const MONEY_SIZES = Object.freeze({
  hero: Object.freeze(text(52, 600, 1, { letterSpacing: "-0.03em" })),
  heroMobile: Object.freeze(text(40, 600, 1, { letterSpacing: "-0.03em" })),
  kpi: Object.freeze(text(22, 600, 1.1)),
  kpiMobile: Object.freeze(text(16, 600, 1.1)),
  figure: Object.freeze(text(20, 600, 1.1)),
  row: Object.freeze(text(14, 600, 1.5)),
  // Cartões (FE-F01). metric = números de Compromissos e métricas; display = fatura em foco / total; invoice = painel da fatura.
  metric: Object.freeze(text(28, 600, 1.1, { letterSpacing: "-0.02em" })),
  display: Object.freeze(text(36, 600, 1.05, { letterSpacing: "-0.02em" })),
  invoice: Object.freeze(text(44, 600, 1.05, { letterSpacing: "-0.02em" })),
});

/**
 * Estilos de texto da Visão Geral por papel (família, tamanho, peso, line-height; sem cor).
 * Cor vem de `T` (ver DESIGN.md, tabela papel -> token). Sufixo `Mobile` = variante do celular.
 */
export const TYPE = Object.freeze(
  Object.fromEntries(
    Object.entries({
      lead: text(16, 400, 1.6),
      kpiLabel: text(12, 600, 1.5, caps("0.06em")),
      kpiLabelMobile: text(11, 600, 1.5, caps("0.06em")),
      cardTitle: text(16, 600, 1.2),
      cardTitleMobile: text(15, 600, 1.2),
      drawerSubtitle: text(14, 700, 1.5),
      drawerTitle: text(20, 700, 1.2),
      sheetTitle: text(17, 600, 1.2),
      rowName: text(14, 600, 1.5),
      rowText: text(14, 400, 1.5),
      rowTextSheet: text(15, 400, 1.5),
      rowMeta: text(12, 400, 1.5),
      support: text(13, 400, 1.5),
      // Dívidas (A2): dinheiro e números dentro de linhas de apoio (“Dívidas **R$ 359.823,88** · Cartões **R$ 6.960,00**”).
      supportStrong: text(13, 700, 1.5),
      note: text(12, 400, 1.5),
      link: text(13, 600, 1.5),
      verdict: text(11, 700, 1.5, { letterSpacing: "0.02em" }),
      stateTag: text(12, 700, 1.5),
      groupLabel: text(12, 700, 1.5, { textTransform: "uppercase" }),
      tip: text(12, 400, 1.5),
      bubble: text(12, 600, 1.5),
      bubbleForecast: text(11, 500, 1.5),
      chipLabel: text(12, 600, 1.5),
      chipValue: text(13, 600, 1.5),
      // Cartões (FE-F01). Line-height 1.5 (convenção); títulos grandes 1.2.
      largeTitle: text(34, 700, 1.2, { letterSpacing: "-0.02em" }),
      screenTitle: text(28, 700, 1.3),
      button: text(14, 600, 1.5),
      buttonSm: text(13, 600, 1.5),
      buttonMobile: text(15, 600, 1.5),
      buttonLg: text(16, 600, 1.5),
      emptyTitle: text(30, 700, 1.2, { letterSpacing: "-0.02em" }),
      emptyTitleMobile: text(24, 700, 1.2, { letterSpacing: "-0.02em" }),
      tab: text(14, 500, 1.5),
      input: text(15, 500, 1.5),
      inputMobile: text(16, 400, 1.5),
      navAction: text(17, 500, 1.5),
      tableHead: text(11, 700, 1.5, { textTransform: "uppercase" }),
      caption: text(11, 400, 1.5),
      captionStrong: text(11, 600, 1.5),
      axisLabel: text(11, 500, 1.5),
      axisLabelActive: text(11, 700, 1.5),
      chartAxis: text(10, 400, 1.5),
      chartAxisActive: text(10, 700, 1.5),
    }).map(([k, v]) => [k, Object.freeze(v)]),
  ),
);

/** Arte do cartão de crédito (FE-F01): nome, final, meta, faixa, rótulo, valor, rodapé, marca; `g*` = versão do grupo. */
export const WALLET_TYPE = Object.freeze(
  Object.fromEntries(
    Object.entries({
      name: text(16, 700, 1.5),
      last: text(13, 400, 1.5),
      meta: text(11, 400, 1.5),
      strip: text(15, 700, 1.5),
      label: text(12, 400, 1.5),
      amount: text(30, 600, 1.1, { letterSpacing: "-0.02em" }),
      foot: text(12, 400, 1.5),
      brand: text(14, 700, 1.5, { letterSpacing: "0.04em" }),
      gName: text(14, 700, 1.5),
      gAmount: text(24, 600, 1.1),
      gBrand: text(12, 700, 1.5),
    }).map(([k, v]) => [k, Object.freeze(v)]),
  ),
);
