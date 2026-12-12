import React, { useEffect, useRef } from "react";
import { ANA_LAPTOP_VIDEO, ANA_POSES, ANA_POSE_ALT, ANA_WIDTH, WIDE_POSES } from "./anaPoses.js";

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

/**
 * Ana "saltando" de um círculo azul (as telas inicial, final e cada passo): proporção 300×210, a cabeça e os braços passam
 * por cima do círculo e o corpo é cortado pela borda de baixo. Tudo em % do próprio quadro, então escala com `width`.
 * `laptop` é o vídeo recortado (sem fundo próprio); `phone` e `laptop` usam a moldura de baixo mais larga.
 */
const popMask = (rx) =>
  `linear-gradient(#000,#000) 0 0/100% 59.5% no-repeat, radial-gradient(ellipse ${rx}% 35.7% at 50% 59.5%,#000 99%,transparent 100%)`;

export function AnaPopFigure({ pose = "waving", alt, width = 300, style }) {
  const reduced = typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ref = useRef(null);
  const isLaptop = pose === "laptop";
  // Alguns navegadores móveis ignoram `autoplay`: tenta tocar ao montar e no primeiro toque na tela.
  useEffect(() => {
    const v = ref.current;
    if (!isLaptop || !v || reduced || typeof v.play !== "function") return undefined;
    const tryPlay = () => { try { const r = v.play(); if (r && typeof r.catch === "function") r.catch(() => {}); } catch { /* sem reprodução */ } };
    tryPlay();
    document.addEventListener("touchstart", tryPlay, { once: true, passive: true });
    document.addEventListener("pointerdown", tryPlay, { once: true });
    return () => { document.removeEventListener("touchstart", tryPlay); document.removeEventListener("pointerdown", tryPlay); };
  }, [isLaptop, reduced]);

  const mask = popMask(WIDE_POSES.includes(pose) ? 38 : 25);
  const layer = { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", WebkitMask: mask, mask };
  const label = alt ?? ANA_POSE_ALT[pose] ?? "Ana, a assistente do Fincla";
  return (
    <div data-testid="ana-pop" data-pose={pose} style={{ position: "relative", width, aspectRatio: "300 / 210", maxWidth: "100%", flexShrink: 0, ...style }}>
      <div aria-hidden="true" style={{ position: "absolute", left: "25%", top: "23.8%", width: "50%", aspectRatio: "1", borderRadius: "50%", background: "linear-gradient(160deg,#5088ED,#3156A8)" }} />
      {isLaptop ? (
        <video
          ref={ref}
          data-testid="ana-laptop-video"
          aria-label={label}
          role="img"
          poster={ANA_POSES.laptop}
          autoPlay={!reduced}
          loop
          muted
          playsInline
          preload="auto"
          style={{ ...layer, objectFit: "cover" }}
        >
          <source src={ANA_LAPTOP_VIDEO} type="video/webm" />
        </video>
      ) : (
        <img src={ANA_POSES[pose] ?? ANA_POSES.waving} alt={label} draggable={false} style={layer} />
      )}
    </div>
  );
}
