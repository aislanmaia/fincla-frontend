import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { readHeight, widthBucket, writeHeight } from "./dashboardShape.js";

const MORPH_MIN_MS = 240;
const MORPH_MAX_MS = 1400;
/** Velocidade média (px/ms): com esta curva o pico é ≈ 2× a média; 0,11 px/ms mantém o pico abaixo de 8 px por quadro (medido). */
const MORPH_PX_PER_MS = 0.11;
/**
 * Curva suave nas duas pontas (a do PLANO, `.32,.72,0,1`, é tão rápida no começo que um deslize de 57 px passava de
 * 11 px por quadro; esta fica abaixo de 8 — medido).
 */
const MORPH_EASE = "cubic-bezier(.4,0,.2,1)";

/** Deslizes em andamento (fim e diferença): o que se soma ao mesmo tempo anda mais rápido, então a duração conta a soma. */
const inFlight = [];

/** Seções que estão aparecendo agora (esqueleto visível ou conteúdo): se uma delas está embaixo, o que cresce em cima a empurra. */
const visibleSections = new Set();

/** Só para testes. */
export function clearMorphMemory() {
  inFlight.length = 0;
  visibleSections.clear();
}

const prefersReducedMotion = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Altura de uma seção entre o esqueleto e o dado:
 *  1. lembra a altura FINAL medida (por organização e largura de tela) e o esqueleto seguinte usa como mínimo;
 *  2. sem medida guardada, quando o dado chega maior ou menor que o esqueleto, a altura do contêiner anima do
 *     tamanho do esqueleto ao real (240 ms; mais devagar quanto maior a diferença, até 1400 ms, para nenhum quadro andar mais que 8 px) (o que está abaixo desliza em vez de pular); com reduced-motion, sem animação.
 * `morph: false` para um bloco que mora dentro de outro que já desliza (o de fora mede o tamanho final do conteúdo;
 * dois deslizes aninhados faziam o de fora medir o de dentro ainda recolhido).
 * `sentinel` vai dentro do Card (`display: none`); o Card é o pai dele. `skeleton` = a seção está desenhando o esqueleto.
 */
export function useSectionHeight(orgId, name, { skeleton, hidden = false, morph = true }) {
  const ref = useRef(null);
  const key = `${name}:${widthBucket()}`;
  const minHeight = useMemo(() => readHeight(orgId, key), [orgId, key]);
  const lastSkeletonH = useRef(0);
  const wasSkeleton = useRef(skeleton);
  const wasVisible = useRef(false); // o esqueleto chegou a aparecer? (em 'blank' nada se vê, então nada precisa deslizar)
  const morphing = useRef(false);
  const timer = useRef(null);
  const idRef = useRef(Symbol(name));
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
      if (!hidden) wasVisible.current = true;
      lastSkeletonH.current = el.getBoundingClientRect().height;
      return;
    }
    if (wasSkeleton.current) {
      wasSkeleton.current = false;
      const othersVisible = [...visibleSections].some((id) => id !== idRef.current);
      const visible = wasVisible.current || othersVisible;
      wasVisible.current = false;
      const natural = el.getBoundingClientRect().height;
      const from = lastSkeletonH.current;
      if (morph && visible && from > 0 && natural > 0 && Math.abs(natural - from) > 1 && !prefersReducedMotion()) {
        morphing.current = true;
        el.style.overflow = "hidden";
        el.style.height = `${Math.round(from)}px`;
        void el.offsetHeight; // fixa o ponto de partida antes de ligar a transição
        const delta = Math.abs(natural - from);
        const now = performance.now();
        const others = inFlight.filter((f) => f.end > now).reduce((a, f) => a + f.delta, 0);
        const ms = Math.round(Math.min(MORPH_MAX_MS, Math.max(MORPH_MIN_MS, (delta + others) / MORPH_PX_PER_MS)));
        inFlight.push({ end: now + ms, delta });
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

  // Registro de quem aparece: esqueleto visível ou conteúdo.
  useEffect(() => {
    const id = idRef.current;
    if (!skeleton || !hidden) visibleSections.add(id);
    else visibleSections.delete(id);
    return undefined;
  }, [skeleton, hidden]);
  useEffect(() => {
    const id = idRef.current;
    return () => {
      visibleSections.delete(id);
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const sentinel = <span ref={ref} hidden aria-hidden="true" style={{ minWidth: 0 }} />;
  return { sentinel, minHeight: minHeight || undefined };
}
