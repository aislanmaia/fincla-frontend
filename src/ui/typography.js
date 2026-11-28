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
