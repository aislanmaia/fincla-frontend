import React from "react";

import { SIZE, T, colorTone } from "../tokens";
import { G, NUM, TYPE } from "../typography";

const channel = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/**
 * O tom escuro da cor garante 4,5:1 sobre branco, mas não sobre o fundo `tint` (cores muito claras, como o amarelo, ficam
 * em ~4,3). Escurece mais um passo por vez até o texto passar de 4,5:1 sobre o fundo da pílula (N25: texto no tom escuro).
 */
function readableOn(base, background) {
  let text = colorTone(base, "strong");
  for (let i = 0; i < 4 && contrast(text, background) < 4.5; i += 1) text = colorTone(text, "strong");
  return text;
}

/**
 * Pílula de categoria (T76–T78, N25): 11/600, pad 2 8, pílula; texto no tom escuro e fundo no tom claro da cor da
 * categoria (`colorTone`); cor nula parte de `T.categoryNeutral`, nunca cor por posição. Corta em `maxWidth` (160, ou a
 * coluna se for mais estreita) com reticências e `title` com o nome inteiro.
 */
export function CategoryPill({ name, color, maxWidth = SIZE.categoryPillMax }) {
  const base = color ?? T.categoryNeutral;
  const background = colorTone(base, "tint");
  return (
    <span
      title={name}
      style={{
        ...G,
        ...NUM,
        ...TYPE.captionStrong,
        display: "inline-block",
        boxSizing: "border-box",
        maxWidth: `min(${maxWidth}px, 100%)`,
        verticalAlign: "middle",
        padding: "2px 8px", // tokens-ok: pad 2 8 da pílula (T76)
        borderRadius: 999, // tokens-ok: pílula
        background,
        color: readableOn(base, background),
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      }}
    >
      {name}
    </span>
  );
}
