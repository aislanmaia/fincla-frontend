import React from "react";

/**
 * Fundo animado do onboarding (spec §2 "Fundo animado" e §9.10). CSS puro; só `transform` anima.
 * - desktop: 3 manchas (azul, menta, lilás) por toda a tela, ciclos de 19s, 24s e 21s.
 * - celular (suave, sem reforço): `variant="aurora"` (boas-vindas e pronto) ou `"blobs"` (2 manchas, passos 2 a 6).
 * O véu do painel direito e o "centro limpo" ficam com quem usa; aqui é só o fundo.
 * Posições em %/px relativos ao contêiner (nunca `vh`). `prefers-reduced-motion: reduce` = estático.
 */

export const BACKDROP_CSS = `
.fincla-ob-bd{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:0}
.fincla-ob-bd *{pointer-events:none}
.fincla-ob-blob{position:absolute;border-radius:50%;will-change:transform}
.fincla-ob-orbit{position:absolute;inset:-12%;will-change:transform}

@keyframes fincla-ob-d1{0%{transform:translate3d(0,0,0)}25%{transform:translate3d(60%,40%,0)}50%{transform:translate3d(120%,-10%,0)}75%{transform:translate3d(50%,-45%,0)}100%{transform:translate3d(0,0,0)}}
@keyframes fincla-ob-d2{0%{transform:translate3d(0,0,0)}25%{transform:translate3d(-70%,-30%,0)}50%{transform:translate3d(-130%,25%,0)}75%{transform:translate3d(-40%,55%,0)}100%{transform:translate3d(0,0,0)}}
@keyframes fincla-ob-d3{0%{transform:translate3d(0,0,0)}25%{transform:translate3d(-45%,50%,0)}50%{transform:translate3d(35%,70%,0)}75%{transform:translate3d(85%,15%,0)}100%{transform:translate3d(0,0,0)}}
@keyframes fincla-ob-m1{0%{transform:translate3d(0,0,0)}25%{transform:translate3d(-18%,22%,0)}50%{transform:translate3d(-30%,6%,0)}75%{transform:translate3d(-8%,-14%,0)}100%{transform:translate3d(0,0,0)}}
@keyframes fincla-ob-m2{0%{transform:translate3d(0,0,0)}25%{transform:translate3d(20%,-18%,0)}50%{transform:translate3d(34%,-4%,0)}75%{transform:translate3d(10%,16%,0)}100%{transform:translate3d(0,0,0)}}
@keyframes fincla-ob-orbit{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}

.fincla-ob-d1{animation:fincla-ob-d1 19s ease-in-out infinite}
.fincla-ob-d2{animation:fincla-ob-d2 24s ease-in-out infinite}
.fincla-ob-d3{animation:fincla-ob-d3 21s ease-in-out infinite}
.fincla-ob-m1{animation:fincla-ob-m1 10s ease-in-out infinite}
.fincla-ob-m2{animation:fincla-ob-m2 12s ease-in-out infinite}
.fincla-ob-orbit{animation:fincla-ob-orbit 30s linear infinite}

@media (prefers-reduced-motion: reduce){
  .fincla-ob-d1,.fincla-ob-d2,.fincla-ob-d3,.fincla-ob-m1,.fincla-ob-m2,.fincla-ob-orbit{animation:none !important}
}
`;

const BLUE = "radial-gradient(circle at 50% 50%, rgba(80,136,237,.66) 0%, rgba(147,197,253,.35) 45%, rgba(147,197,253,0) 72%)";
const MINT = "radial-gradient(circle at 50% 50%, rgba(110,231,183,.62) 0%, rgba(167,243,208,.26) 45%, rgba(167,243,208,0) 72%)";
const LILAC = "radial-gradient(circle at 50% 50%, rgba(167,139,250,.62) 0%, rgba(196,181,253,.31) 45%, rgba(196,181,253,0) 72%)";

/** Celular: bem suave (Stitch original, sem reforço; o reforço de força e espalhamento é só do desktop). */
const AURORA =
  "conic-gradient(from 0deg at 50% 50%, rgba(80,136,237,.20) 0deg, rgba(147,197,253,.16) 65deg, rgba(147,197,253,0) 130deg, rgba(167,243,208,.15) 190deg, rgba(196,181,253,.17) 260deg, rgba(196,181,253,0) 315deg, rgba(80,136,237,.20) 360deg)";
const M_BLUE = "radial-gradient(circle at 50% 50%, rgba(80,136,237,.22) 0%, rgba(147,197,253,.11) 45%, rgba(147,197,253,0) 70%)";
const M_MINT = "radial-gradient(circle at 50% 50%, rgba(110,231,183,.20) 0%, rgba(167,243,208,.09) 45%, rgba(167,243,208,0) 70%)";

/** Tamanhos do Stitch ×1,25 (px). */
const DESKTOP_BLOBS = [
  { cls: "fincla-ob-d1", bg: BLUE, size: "max(600px, 29vw)", left: "4%", top: "-6%" },
  { cls: "fincla-ob-d2", bg: MINT, size: "max(540px, 26vw)", left: "58%", top: "46%" },
  { cls: "fincla-ob-d3", bg: LILAC, size: "max(560px, 27vw)", left: "52%", top: "-14%" },
];

export function OnboardingBackdrop({ variant = "blobs", isMobile = false }) {
  const aurora = isMobile && variant === "aurora";
  const mobileBlobs = isMobile && !aurora;
  return (
    <div className="fincla-ob-bd" aria-hidden="true" data-testid="onboarding-backdrop" data-mode={aurora ? "aurora" : mobileBlobs ? "mobile-blobs" : "desktop-blobs"}>
      <style>{BACKDROP_CSS}</style>
      {aurora && <div className="fincla-ob-orbit" style={{ background: AURORA, filter: "blur(40px)" }} />}
      {mobileBlobs && (
        <>
          <div className="fincla-ob-blob fincla-ob-m1" style={{ right: "-6%", top: "-4%", width: "52%", aspectRatio: "52 / 40", background: M_BLUE, filter: "blur(44px)" }} />
          <div className="fincla-ob-blob fincla-ob-m2" style={{ left: "-8%", bottom: "-4%", width: "50%", aspectRatio: "50 / 38", background: M_MINT, filter: "blur(48px)" }} />
        </>
      )}
      {!isMobile &&
        DESKTOP_BLOBS.map((b) => (
          <div key={b.cls} className={`fincla-ob-blob ${b.cls}`} style={{ left: b.left, top: b.top, width: b.size, height: b.size, background: b.bg, filter: "blur(60px)" }} />
        ))}
    </div>
  );
}
