import React, { useEffect, useRef } from "react";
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
  const ref = useRef(null);
  // Alguns navegadores móveis ignoram `autoplay`: tenta tocar ao montar e no primeiro toque na tela.
  useEffect(() => {
    const v = ref.current;
    if (!v || reduced || typeof v.play !== "function") return undefined;
    const tryPlay = () => { try { const r = v.play(); if (r && typeof r.catch === "function") r.catch(() => {}); } catch { /* sem reprodução */ } };
    tryPlay();
    document.addEventListener("touchstart", tryPlay, { once: true, passive: true });
    document.addEventListener("pointerdown", tryPlay, { once: true });
    return () => { document.removeEventListener("touchstart", tryPlay); document.removeEventListener("pointerdown", tryPlay); };
  }, [reduced]);
  return (
    <video
      ref={ref}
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
      <source src="/ana/laptop.mp4?v=2" type="video/mp4" />
    </video>
  );
}

/**
 * Ana "saltando" de um círculo azul (as telas inicial e final, como no Canvas): 300×210, a cabeça e os braços passam
 * por cima do círculo e o corpo é cortado pela borda de baixo.
 */
const POP_MASK = "linear-gradient(#000,#000) 0 0/100% 125px no-repeat, radial-gradient(circle 75px at 150px 125px,#000 74.5px,transparent 75px)";
export function AnaPopFigure({ pose = "waving", alt, compact = false, style }) {
  return (
    <div data-testid="ana-pop" style={{ position: "relative", width: 300, height: 210, maxWidth: "100%", flexShrink: 0, ...(compact ? { transform: "scale(.76)", transformOrigin: "top center", marginBottom: -50 } : null), ...style }}>
      <div aria-hidden="true" style={{ position: "absolute", left: 75, top: 50, width: 150, height: 150, borderRadius: "50%", background: "linear-gradient(160deg,#5088ED,#3156A8)" }} />
      <img
        src={ANA_POSES[pose] ?? ANA_POSES.waving}
        alt={alt ?? ANA_POSE_ALT[pose] ?? "Ana, a assistente do Fincla"}
        draggable={false}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", WebkitMask: POP_MASK, mask: POP_MASK }}
      />
    </div>
  );
}
