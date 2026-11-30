import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { readHeight, widthBucket, writeHeight } from "./dashboardShape.js";

const MORPH_MIN_MS = 240;
const MORPH_MAX_MS = 480;
/** Duração do deslize: 200 ms + 1,5 ms por px de diferença, entre 240 e 480 ms. */
const morphDuration = (px) => Math.round(Math.min(MORPH_MAX_MS, Math.max(MORPH_MIN_MS, 200 + 1.5 * px)));
/** Curva suave nas duas pontas: o deslize não começa com um tranco. */
const MORPH_EASE = "cubic-bezier(.4,0,.2,1)";

/** Deslizes em andamento (fim e diferença): o que se soma ao mesmo tempo conta na duração do próximo. */
let inFlight = [];
/** Seções que estão aparecendo agora (esqueleto visível ou conteúdo): se uma delas está embaixo, o que cresce em cima a empurra. */
const visibleSections = new Set();

/** Só para testes. */
export function clearMorphMemory() {
  inFlight = [];
  visibleSections.clear();
}

const prefersReducedMotion = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Altura de uma seção entre o esqueleto e o dado:
 *  1. lembra a altura FINAL medida (por organização e largura de tela) e o esqueleto seguinte usa como mínimo;
 *  2. sem medida guardada, quando o dado chega maior ou menor que o esqueleto, a altura do contêiner anima do
 *     tamanho do esqueleto ao real (240–480 ms conforme a diferença); com reduced-motion, sem animação.
 * `morph: false` para um bloco que mora dentro de outro que já desliza (o de fora mede o tamanho final do conteúdo;
 * dois deslizes aninhados faziam o de fora medir o de dentro ainda recolhido).
 * `sentinel` vai dentro do Card (`display: none`); o Card é o pai dele. `skeleton` = a seção está desenhando o esqueleto.
 *
 * Trabalho de layout só quando algo muda (troca esqueleto ↔ dado e `ResizeObserver`): nada de medir a cada render.
 */
export function useSectionHeight(orgId, name, { skeleton, hidden = false, morph = true }) {
  const ref = useRef(null);
  const key = `${name}:${widthBucket()}`;
  const minHeight = useMemo(() => readHeight(orgId, key), [orgId, key]);
  const live = useRef({});
  live.current = { orgId, key, name, skeleton, hidden, morph };
  const lastSkeletonH = useRef(0);
  const wasSkeleton = useRef(skeleton);
  const wasVisible = useRef(false); // o esqueleto chegou a aparecer? (em 'blank' nada se vê, então nada precisa deslizar)
  const morphing = useRef(false);
  const timer = useRef(null);
  const lastWritten = useRef("");
  const idRef = useRef(Symbol(name));

  const persist = (el) => {
    // A largura vale no instante da medida (o observador roda depois de a janela mudar, sem novo render).
    const { orgId: o, name: n } = live.current;
    const k = `${n}:${widthBucket()}`;
    const h = Math.round(el.getBoundingClientRect().height);
    if (o && h > 0 && `${k}|${h}` !== lastWritten.current) {
      lastWritten.current = `${k}|${h}`;
      writeHeight(o, k, h);
    }
  };
  const settle = (el) => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    el.style.height = "";
    el.style.transition = "";
    el.style.overflow = "";
    morphing.current = false;
  };

  useLayoutEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    // Um deslize pendente (troca rápida esqueleto ↔ dado) termina aqui: o timer anterior nunca limpa o estilo do seguinte.
    if (morphing.current) settle(el);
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
        const delta = Math.abs(natural - from);
        const now = performance.now();
        inFlight = inFlight.filter((f) => f.end > now); // poda: os que já terminaram não contam
        const others = inFlight.reduce((a, f) => a + f.delta, 0);
        const ms = morphDuration(delta + others);
        inFlight.push({ end: now + ms, delta });
        morphing.current = true;
        el.style.overflow = "hidden";
        el.style.height = `${Math.round(from)}px`;
        void el.offsetHeight; // fixa o ponto de partida antes de ligar a transição
        el.style.transition = `height ${ms}ms ${MORPH_EASE}`;
        el.style.height = `${Math.round(natural)}px`;
        timer.current = window.setTimeout(() => {
          settle(el);
          persist(el);
        }, ms + 40);
        return;
      }
    }
    persist(el);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skeleton]);

  // Conteúdo final que muda de altura depois (nova linha, quebra de texto): a medida guardada acompanha.
  // No esqueleto, acompanha o tamanho dele (ponto de partida do próximo deslize).
  useEffect(() => {
    const el = ref.current?.parentElement;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => {
      if (morphing.current) return;
      if (live.current.skeleton) lastSkeletonH.current = el.getBoundingClientRect().height;
      else persist(el);
    });
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
