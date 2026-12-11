import React from "react";
import { ANA_POSES, ANA_POSE_ALT, ANA_WIDTH } from "./anaPoses.js";

/** Imagem estática da Ana. `size`: "default" (116), "done" (132) ou "welcome" (172); ou um número em px. */
export function AnaPose({ pose = "waving", size = "default", alt, style }) {
  const src = ANA_POSES[pose] ?? ANA_POSES.waving;
  const width = typeof size === "number" ? size : (ANA_WIDTH[size] ?? ANA_WIDTH.default);
  return (
    <img
      src={src}
      alt={alt ?? ANA_POSE_ALT[pose] ?? "Ana, a assistente do Fincla"}
      width={width}
      draggable={false}
      style={{ display: "block", width, maxWidth: "100%", height: "auto", flexShrink: 0, ...style }}
    />
  );
}
