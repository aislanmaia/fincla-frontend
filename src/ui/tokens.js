/** Tokens hex da UI da Fincla. Fonte da verdade — nada espelha isto aqui. */
export const T = {
  bg: "#F8F7F5",
  surface: "#FFFFFF",
  surfaceHov: "#F9FAFB",
  border: "#E2E5EA",
  borderHov: "#D1D5DB",
  ink: "#0F0F0D",
  inkMid: "#374151",
  inkLight: "#4B5563",
  // WCAG 1.4.3 (texto): #9CA3AF (era) dava ~2.5:1 sobre branco/bg — reprova o
  // mínimo de 4.5:1. #646E7C passa com folga nas 3 superfícies onde aparece
  // como TEXTO: 5.17:1 sobre surface (#FFFFFF), 4.83:1 sobre bg (#F8F7F5),
  // 4.70:1 sobre grayLight (#F3F4F6) — a revisão adversarial pegou #6B7280
  // (tentativa anterior) reprovando 4.39:1 nessa terceira combinação.
  inkGhost: "#646E7C",
  // Uso DECORATIVO/inativo (WCAG 1.4.3 não se aplica a não-texto; 1.4.11
  // isenta componentes inativos): fundo de CTA desabilitado, alça de sheet,
  // preenchimento de barra, ponto de status. Mantém o tom original claro —
  // escurecer aqui fazia um botão desabilitado ler como "quase habilitado".
  // Nunca use para texto: reprova 1.4.3 (é o #9CA3AF original).
  inkFaint: "#9CA3AF",
  categoryNeutral: "#6B7280",
  blue: "#2563EB",
  blueLight: "#EFF6FF",
  blueBar: "#60A5FA",
  red: "#DC2626",
  redLight: "#FEF2F2",
  redBar: "#F87171",
  green: "#059669",
  greenLight: "#ECFDF5",
  greenBar: "#34D399",
  greenBorder: "#A7F3D0",
  // Tons fortes: fundo sólido de balão com texto branco (contraste >= 5:1; o tom base não chega no âmbar).
  greenDeep: "#047857",
  amberDeep: "#B45309",
  redDeep: "#B91C1C",
  amber: "#D97706",
  amberLight: "#FFFBEB",
  amberBar: "#FBBF24",
  amberBorder: "#FDE68A",
  purple: "#7C3AED",
  purpleLight: "#F5F3FF",
  purpleBar: "#A78BFA",
  /** Visão do cliente (consultor): texto roxo escuro e borda roxa. */
  purpleDark: "#5B21B6",
  purpleBorder: "#DDD6FE",
  grayLight: "#F3F4F6",
  darkBg: "#1A1A2E",
  darkText: "#F1F5F9",
  darkMuted: "#94A3B8",
  darkPurple: "#C4B5FD",
  darkRed: "#F87171",
  sm: "0 1px 2px rgba(0,0,0,0.05)",
  md: "0 4px 12px rgba(0,0,0,0.07)",
  lg: "0 8px 28px rgba(0,0,0,0.10)",
  // Sombra de painel flutuante (drawer). Portada da referência `cons-shared.jsx`.
  xl: "0 16px 48px rgba(0,0,0,0.14)",
  dark: "0 8px 32px rgba(0,0,0,0.35)",

  // --- Visão Geral (pacote 13a; spec: ESCALA.md). Só acrescenta; nada acima mudou. ---
  /** Texto da etiqueta "Atenção" (fundo `amberLight`). Distinto de `amberDeep` (balão). */
  amberInk: "#92400E",
  /** Hover de link e texto da opção escolhida no seletor (fundo `blueLight`). */
  blueDeep: "#1D4ED8",
  /** Ponto de partida do degradê do card principal, por estado (ver `cardGradient`). */
  gradRed: "#FBE3E3",
  gradAmber: "#FCEFD2",
  gradGreen: "#E6F5EC",
  /** Sombras por papel: gaveta, folha (celular), balão/dica e painel suspenso. Card não tem sombra. */
  drawer: "0 16px 48px rgba(0,0,0,0.10)",
  sheet: "0 -8px 32px rgba(0,0,0,0.12)",
  pop: "0 6px 18px rgba(15,15,13,0.18)",
  panel: "0 12px 32px rgba(15,15,13,0.14)",
  /** Véu atrás de gaveta, folha e modal. */
  scrim: "rgba(15,15,13,0.35)",
};

/** Escala de espaçamento da Visão Geral (px). Use `SPACE[10]`. 18 e 22 não existem: viram 20 (22 só em `CARD_PAD`). */
export const SPACE = Object.freeze({ 2: 2, 4: 4, 6: 6, 8: 8, 10: 10, 12: 12, 14: 14, 16: 16, 20: 20, 24: 24, 28: 28 });

/** Padding de card da Visão Geral: comum (computador / celular) e card principal (computador / celular). */
export const CARD_PAD = Object.freeze({ desktop: "20px 22px", mobile: "14px 16px", main: "24px 28px", mainMobile: "18px" });

/** Raios por papel. `drawer` e `sheet` são strings de 4 cantos. */
export const RADIUS = Object.freeze({
  pill: 999,
  card: 16,
  control: 10,
  controlSm: 9,
  chip: 12,
  option: 8,
  panel: 14,
  modal: 18,
  swatch: 2,
  drawer: "16px 0 0 16px",
  sheet: "20px 20px 0 0",
});

/** Altura (px) das barras de progresso por papel. */
export const BAR_H = Object.freeze({ invoice: 6, category: 8, income: 10, incomeMobile: 8 });

/** Marca de "hoje" sobre a barra de renda (cor `T.ink`); `top` negativo a centraliza na barra. */
export const BAR_TODAY_MARK = Object.freeze({ width: 2, height: 16, top: -4 });

/** Medidas fixas de componentes da Visão Geral (px), da prancha inteira (E18, E20). */
export const SIZE = Object.freeze({ cardChipHeight: 52, cardChipHeightMobile: 48, periodTriggerWidth: 250, periodTriggerHeight: 48, tipWidth: 260 });

/**
 * Degradê radial do card principal. `tone` = `T.gradRed|gradAmber|gradGreen`.
 * Parada em 55% para todas as cores (Owner, 29/11). No celular a elipse é 120% x 120%.
 */
export const cardGradient = (tone, isMobile = false) =>
  `radial-gradient(${isMobile ? "120% 120%" : "120% 160%"} at 0% 0%, ${tone} 0%, ${T.surface} 55%)`;

/** A altura mínima de um alvo de toque no celular (WCAG 2.5.5 / diretrizes do iOS e do Android). */
export const TOUCH_TARGET = 44;
