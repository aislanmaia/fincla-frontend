import React, { createContext, useContext } from "react";
import { T } from "../tokens";

/**
 * Fase do esqueleto à volta: "blank" (carga < 150 ms: com a medida, sem barras, invisível) ou
 * "skeleton" (barras visíveis, entram com fade). Sem provedor, vale "skeleton".
 */
export const SkelPhase = createContext("skeleton");

/**
 * Texto-esqueleto: o MESMO elemento e o MESMO estilo do texto final, com uma amostra do
 * mesmo comprimento em `color: transparent` sobre cinza. A caixa de linha sai idêntica à do
 * conteúdo por construção (fonte, tamanho, altura de linha), em qualquer largura.
 */
export function SkelText({ sample, style, as: Tag = "span" }) {
  const phase = useContext(SkelPhase);
  return (
    <Tag
      aria-hidden="true"
      className="fincla-skel"
      data-phase={phase}
      style={{ ...style, color: "transparent", background: T.grayLight, borderRadius: 6, userSelect: "none" }}
    >
      {sample}
    </Tag>
  );
}

/** Bloco-esqueleto de medida fixa (barra, selo, ícone). */
export function SkelBlock({ width = "100%", height, radius = 8, style }) {
  const phase = useContext(SkelPhase);
  return (
    <div
      aria-hidden="true"
      className="fincla-skel"
      data-phase={phase}
      style={{ width, height, borderRadius: radius, background: T.grayLight, flexShrink: 0, ...style }}
    />
  );
}
