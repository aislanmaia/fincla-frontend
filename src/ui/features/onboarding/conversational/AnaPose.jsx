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

/** Ana digitando no notebook (vídeo curto em laço, sem som). Sem movimento (reduced-motion): só o primeiro quadro. */
export function AnaLaptopVideo({ width = 140, style }) {
  const reduced = typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <video
      data-testid="ana-laptop-video"
      aria-label={ANA_POSE_ALT.laptop}
      role="img"
      poster="/ana/laptop-poster.webp"
      autoPlay={!reduced}
      loop
      muted
      playsInline
      preload="auto"
      width={width}
      style={{ display: "block", width, maxWidth: "100%", aspectRatio: "858 / 1072", height: "auto", borderRadius: 16, flexShrink: 0, background: "#E3EAF8", ...style }}
    >
      <source src="/ana/laptop.mp4" type="video/mp4" />
    </video>
  );
}
