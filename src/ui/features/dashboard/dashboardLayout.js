/**
 * Grade da Visão Geral por faixa de largura da ÁREA DE CONTEÚDO (medida no elemento, não na janela).
 *
 *  one  (< 960)        uma coluna
 *  two  (960 a 1535)   principal 2/3 (ritmo, últimas transações) + lateral 1/3 (para onde foi, faturas, próximos)
 *  wide (>= 1536)      duas linhas: 8+4 (ritmo, para onde foi) e 5+4+3 (transações, faturas, próximos)
 *
 * Os mesmos cinco blocos aparecem em toda faixa; só mudam colunas, ordem e tamanho. Medidas da prancha
 * (`Proposta.dc.html`): colunas `minmax(0,2fr) minmax(320px,1fr)`, vão de 20.
 */

export const TWO_COLUMN_MIN = 960;
export const WIDE_MIN = 1536;
export const GAP = 20;

/** Blocos na ordem do DOM: coluna principal, depois a lateral. */
export const CELLS = ["rhythm", "recent", "where", "invoices", "upcoming"];

export function bandForWidth(width) {
  if (width >= WIDE_MIN) return "wide";
  if (width >= TWO_COLUMN_MIN) return "two";
  return "one";
}

/** Ordem visual em uma coluna (prancha do celular: faturas, para onde foi, transações; ritmo e próximos, que ela não mostra, depois). */
const ONE_ORDER = { invoices: 1, where: 2, recent: 3, rhythm: 4, upcoming: 5 };

const WIDE_TOP = {
  rhythm: { gridColumn: "1 / 9", gridRow: "1" },
  where: { gridColumn: "9 / 13", gridRow: "1" },
};
/** Linha de baixo: 5+4+3; sem faturas e/ou próximos, quem sobra ocupa as 12 colunas (sem vão). */
function wideBottom(present) {
  const has = (k) => present.includes(k);
  const row = { gridRow: "2" };
  if (has("invoices") && has("upcoming")) {
    return { recent: { ...row, gridColumn: "1 / 6" }, invoices: { ...row, gridColumn: "6 / 10" }, upcoming: { ...row, gridColumn: "10 / 13" } };
  }
  if (has("invoices") || has("upcoming")) {
    const other = has("invoices") ? "invoices" : "upcoming";
    return { recent: { ...row, gridColumn: "1 / 8" }, [other]: { ...row, gridColumn: "8 / 13" } };
  }
  return { recent: { ...row, gridColumn: "1 / 13" } };
}

/** Estilos do contêiner, das duas colunas e de cada célula para a faixa. */
export function gridStyles(band, present = CELLS) {
  const columns = {
    one: "minmax(0, 1fr)",
    two: "minmax(0, 2fr) minmax(320px, 1fr)",
    wide: "repeat(12, minmax(0, 1fr))",
  }[band];
  const root = {
    display: "grid",
    gridTemplateColumns: columns,
    gap: GAP,
    alignItems: band === "wide" ? "stretch" : "start",
    minWidth: 0,
  };
  /**
   * O DOM é o MESMO em toda faixa (nenhum card remonta ao trocar de faixa): duas colunas (principal e lateral)
   * com as células dentro. Só a faixa de duas colunas as empilha; nas outras elas somem da árvore de layout
   * (`display: contents`, como no protótipo) e as células são posicionadas direto na grade.
   */
  const col = band === "two" ? { display: "flex", flexDirection: "column", gap: GAP, minWidth: 0 } : { display: "contents" };
  const bottom = wideBottom(present);
  const cell = (key) => {
    const base = { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0, position: "relative", zIndex: 1 };
    if (band === "one") return { ...base, order: ONE_ORDER[key] };
    if (band === "wide") return { ...base, ...(WIDE_TOP[key] ?? bottom[key]) };
    return base;
  };
  return { root, col, cell };
}
