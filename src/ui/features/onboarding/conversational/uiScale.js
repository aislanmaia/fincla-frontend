/**
 * Escala tipográfica do onboarding. Celular: valores fixos (os padrões de cada componente). Desktop: tudo em unidades `--ob-u`
 * (1px em 1600 de largura; nunca abaixo de .9px nem acima de 1.25px), numa escala curta: 12 · 14 · 16 · 18 · 21 · 34 · 46.
 * Os componentes leem `var(--ob-x, <valor do celular>)`; quem monta a tela só define as variáveis no contêiner raiz.
 */
const u = (n) => `calc(${n} * var(--ob-u))`;

export function scaleVars(isMobile) {
  if (isMobile) return {};
  return {
    "--ob-u": "clamp(.9px, calc(100vw / 1600), 1.25px)",
    "--ob-fs-bubble": u(21),
    "--ob-pad-bubble": `${u(18)} ${u(24)}`,
    "--ob-fs-hint": u(16),
    "--ob-fs-label": u(14),
    "--ob-fs-input": u(18),
    "--ob-h-input": u(54),
    "--ob-fs-opt": u(17),
    "--ob-h-opt": u(50),
    "--ob-padx-opt": u(22),
    "--ob-fs-day": u(17),
    "--ob-h-day": u(48),
    "--ob-fs-btn": u(18),
    "--ob-h-btn": u(56),
    "--ob-fs-link": u(16),
    "--ob-fs-small": u(14),
    "--ob-pad-card": u(24),
    "--ob-gap": u(18),
    "--ob-fs-title": u(46),
    "--ob-fs-lead": u(19),
  };
}

/** Um tamanho em "unidades ob" (só desktop; no celular o fallback é 1px por unidade). */
export const ux = (n) => `calc(${n} * var(--ob-u, 1px))`;
