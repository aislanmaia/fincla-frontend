import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { readHeight, widthBucket, writeHeight } from "./dashboardShape.js";

const MORPH_MIN_MS = 240;
const MORPH_MAX_MS = 600;
/** Velocidade média máxima (px/ms): com a curva do PLANO (pico ≈ 2,25× a média) nenhum quadro anda mais que ~8 px. */
const MORPH_PX_PER_MS = 0.21;
/** A curva do PLANO (`--mo-panel-ease`), a mesma de gavetas e folhas. */
const MORPH_EASE = "cubic-bezier(.32,.72,0,1)";

const prefersReducedMotion = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Altura de uma seção entre o esqueleto e o dado:
 *  1. lembra a altura FINAL medida (por organização e largura de tela) e o esqueleto seguinte usa como mínimo;
 *  2. sem medida guardada, quando o dado chega maior ou menor que o esqueleto, a altura do contêiner anima do
 *     tamanho do esqueleto ao real (240 ms; mais devagar quanto maior a diferença, até 600 ms) (o que está abaixo desliza em vez de pular); com reduced-motion, sem animação.
 * `sentinel` vai dentro do Card (`display: none`); o Card é o pai dele. `skeleton` = a seção está desenhando o esqueleto.
 */
export function useSectionHeight(orgId, name, { skeleton }) {
  const ref = useRef(null);
  const key = `${name}:${widthBucket()}`;
  const minHeight = useMemo(() => readHeight(orgId, key), [orgId, key]);
  const lastSkeletonH = useRef(0);
  const wasSkeleton = useRef(skeleton);
  const morphing = useRef(false);
  const timer = useRef(null);
  const lastWritten = useRef(0);

  const persist = (el) => {
    const h = Math.round(el.getBoundingClientRect().height);
    if (orgId && h > 0 && h !== lastWritten.current) {
      lastWritten.current = h;
      writeHeight(orgId, key, h);
    }
  };

  useLayoutEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    if (skeleton) {
      wasSkeleton.current = true;
      lastSkeletonH.current = el.getBoundingClientRect().height;
      return;
    }
    if (wasSkeleton.current) {
      wasSkeleton.current = false;
      const natural = el.getBoundingClientRect().height;
      const from = lastSkeletonH.current;
      if (from > 0 && natural > 0 && Math.abs(natural - from) > 1 && !prefersReducedMotion()) {
        morphing.current = true;
        el.style.overflow = "hidden";
        el.style.height = `${Math.round(from)}px`;
        void el.offsetHeight; // fixa o ponto de partida antes de ligar a transição
        const ms = Math.round(Math.min(MORPH_MAX_MS, Math.max(MORPH_MIN_MS, Math.abs(natural - from) / MORPH_PX_PER_MS)));
        el.style.transition = `height ${ms}ms ${MORPH_EASE}`;
        el.style.height = `${Math.round(natural)}px`;
        timer.current = window.setTimeout(() => {
          el.style.height = "";
          el.style.transition = "";
          el.style.overflow = "";
          morphing.current = false;
          persist(el);
        }, ms + 40);
        return;
      }
    }
    if (!morphing.current) persist(el);
  });

  // Conteúdo final que muda de altura depois (nova linha, quebra de texto): a medida guardada acompanha.
  useEffect(() => {
    const el = ref.current?.parentElement;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => {
      if (!wasSkeleton.current && !morphing.current) persist(el);
    });
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, key]);

  useEffect(() => () => timer.current && window.clearTimeout(timer.current), []);

  const sentinel = <span ref={ref} hidden aria-hidden="true" style={{ minWidth: 0 }} />;
  return { sentinel, minHeight: minHeight || undefined };
}
