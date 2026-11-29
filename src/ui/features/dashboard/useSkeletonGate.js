import { useEffect, useRef, useState } from "react";

/** Até aqui, carregar não mostra cinza (carga rápida não pisca). */
export const SKELETON_DELAY_MS = 150;
/** Uma vez visível, o esqueleto fica ao menos isto (cinza → conteúdo → nada seria pior). */
export const SKELETON_MIN_MS = 300;

/**
 * Fase de uma seção que espera dado:
 *  - "blank":    carregando há menos de 150 ms (contêiner com o tamanho final, sem barras);
 *  - "skeleton": barras visíveis;
 *  - "content":  dado na tela (sem animação: a carga foi rápida ou já estava pronto);
 *  - "enter":    dado na tela que acabou de substituir o esqueleto (entra com fade).
 */
export function useSkeletonGate(loading) {
  const [phase, setPhase] = useState(loading ? "blank" : "content");
  const shownAtRef = useRef(null);
  // O efeito de limpeza roda DEPOIS do commit: um timer que dispare no intervalo não pode acender o esqueleto
  // de um dado que já chegou.
  const loadingRef = useRef(loading);
  loadingRef.current = loading;

  useEffect(() => {
    if (loading) {
      setPhase((p) => (p === "content" || p === "enter" ? "blank" : p));
      if (shownAtRef.current !== null && shownAtRef.current !== undefined) return undefined;
      const id = window.setTimeout(() => {
        if (!loadingRef.current) return;
        shownAtRef.current = performance.now();
        setPhase("skeleton");
      }, SKELETON_DELAY_MS);
      return () => window.clearTimeout(id);
    }
    // Carregou.
    if (shownAtRef.current === null) {
      setPhase("content");
      return undefined;
    }
    const left = Math.max(0, SKELETON_MIN_MS - (performance.now() - shownAtRef.current));
    const id = window.setTimeout(() => {
      shownAtRef.current = null;
      setPhase("enter");
    }, left);
    return () => window.clearTimeout(id);
  }, [loading]);

  // Fase derivada no render: o primeiro quadro nunca é "content" com dado ausente, nem "blank" com dado pronto.
  if (loading && (phase === "content" || phase === "enter")) return "blank";
  if (!loading && phase === "blank") return "content";
  return phase;
}
