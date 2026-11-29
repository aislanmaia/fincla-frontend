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
      note: text(12, 400, 1.5),
      link: text(13, 600, 1.5),
      verdict: text(11, 700, 1.5, { letterSpacing: "0.02em" }),
      stateTag: text(12, 700, 1.5),
      groupLabel: text(12, 700, 1.5, caps("0.06em")),
      groupLabelMobile: text(11, 700, 1.5, caps("0.06em")),
      tip: text(12, 400, 1.5),
      bubble: text(12, 600, 1.5),
      bubbleForecast: text(11, 500, 1.5),
      chipLabel: text(12, 600, 1.5),
      chipValue: text(13, 600, 1.5),
    }).map(([k, v]) => [k, Object.freeze(v)]),
  ),
);
