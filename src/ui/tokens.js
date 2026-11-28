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
};

/** A altura mínima de um alvo de toque no celular (WCAG 2.5.5 / diretrizes do iOS e do Android). */
export const TOUCH_TARGET = 44;
