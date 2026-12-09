import React from "react";

import { RADIUS, T } from "../tokens";
import { G, NUM, TYPE } from "../typography";

/**
 * Etiqueta de movimentação (A2, TX14): “Abatimento de dívida”, “Empréstimo recebido”. Fica no lugar da categoria em
 * Transações, com a mesma caixa da etiqueta de categoria de lá (pad 1px 6px, sem borda): aqui 1 px de borda tracejada
 * `T.borderHov` + pad 0 5px. Fundo `T.bg`, texto `TYPE.captionStrong` `T.inkMid`.
 */
export function MovementTag({ label }) {
  if (!label) return null;
  return (
    <span
      title={label}
      style={{
        ...G,
        ...NUM,
        ...TYPE.captionStrong,
        display: "inline-block",
        boxSizing: "border-box",
        maxWidth: "100%",
        verticalAlign: "middle",
        padding: "0 5px", // tokens-ok: 1 px de borda + 0 5 = a caixa da etiqueta de categoria de Transações (1px 6px)
        borderRadius: RADIUS.pill,
        border: `1px dashed ${T.borderHov}`,
        background: T.bg,
        color: T.inkMid,
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </span>
  );
}
