import { T } from "../../tokens";

/**
 * Cores do estado do card principal ("tom do saldo": degradê, etiqueta e destaque da frase).
 * `strong` é o tom escuro do texto em negrito; `dot` e `chipBg`, os da etiqueta.
 */
export const BALANCE_TONES = {
  red: { gradient: T.gradRed, strong: "#B91C1C", chipBg: T.redLight, chipFg: "#B91C1C", dot: T.red },
  amber: { gradient: T.gradAmber, strong: "#92400E", chipBg: T.amberLight, chipFg: "#92400E", dot: T.amber },
  green: { gradient: T.gradGreen, strong: "#047857", chipBg: T.greenLight, chipFg: "#047857", dot: T.green },
  neutral: { gradient: T.grayLight, strong: T.inkMid, chipBg: T.grayLight, chipFg: T.inkMid, dot: T.inkFaint },
};

/** Cor da barra "da sua renda" ("tom do ritmo"): verde / âmbar / vermelho. */
export const RHYTHM_COLORS = { green: T.green, amber: T.amber, red: T.red };
