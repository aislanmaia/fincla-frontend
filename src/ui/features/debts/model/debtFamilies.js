/**
 * Famílias de dívida (R-G9) e a regra de cor `DEBT_FAMILY_COLOR` (SPEC-telas A2): cores existentes de `T`, nenhuma nova.
 * A família vem do BE (`family`, R-L12 do BE); o FE só traduz. Cartões não são dívida do BE: chave própria da tela.
 */
import { T } from "../../../tokens.js";

export const CARDS_FAMILY = "cards";

const FAMILY_LABEL = Object.freeze({
  home: "Imóvel",
  vehicle: "Veículo",
  loans: "Empréstimos",
  overdraft: "Cheque especial",
  people: "Pessoas",
  other: "Outros",
  [CARDS_FAMILY]: "Cartões",
});

/** Imóvel azul · Veículo roxo · Empréstimos âmbar · Cartões neutro (de `Main`); Outros, Cheque especial e Pessoas: decisão técnica (A2). */
export const DEBT_FAMILY_COLOR = Object.freeze({
  home: T.blue,
  vehicle: T.purple,
  loans: T.amber,
  [CARDS_FAMILY]: T.categoryNeutral,
  other: T.inkGhost,
  overdraft: T.red,
  people: T.green,
});

/** R-G9: nome da família; chave desconhecida → “Outros”. */
export const familyLabel = (family) => FAMILY_LABEL[family] ?? FAMILY_LABEL.other;

/** Cor da família (quadradinho e barra dividida); desconhecida pinta como “Outros”. */
export const familyColor = (family) => DEBT_FAMILY_COLOR[family] ?? DEBT_FAMILY_COLOR.other;
