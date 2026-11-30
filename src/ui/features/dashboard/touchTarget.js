import { TOUCH_TARGET } from "../../tokens";

/**
 * Alvo de toque de 44 px (celular) num controle que na prancha é menor, SEM mudar o que se vê nem o espaço
 * que ele ocupa: a caixa cresce para 44 px de altura e as margens negativas devolvem a diferença, então o texto
 * fica onde estava e a linha em volta não muda de altura. `visualHeight` é a altura de linha do texto (px).
 * Controle em linha com `lineHeight` igual a `visualHeight`; o toque vale a caixa inteira.
 */
export function touchHeight(visualHeight) {
  const extra = Math.max(0, TOUCH_TARGET - visualHeight) / 2;
  return {
    display: "inline-flex",
    alignItems: "center",
    boxSizing: "border-box",
    minHeight: TOUCH_TARGET,
    lineHeight: `${visualHeight}px`,
    marginTop: -extra,
    marginBottom: -extra,
  };
}

/** Botão redondo/quadrado de `visual` px (ex.: o "?"): a caixa toca 44 × 44 e a margem negativa devolve o espaço. */
export function touchBox(visual) {
  const extra = Math.max(0, TOUCH_TARGET - visual) / 2;
  return { width: TOUCH_TARGET, height: TOUCH_TARGET, minHeight: TOUCH_TARGET, margin: -extra };
}
