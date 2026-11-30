import { useEffect, useRef, useState } from "react";

/** Até aqui, carregar não mostra cinza (carga rápida não pisca). */
export const SKELETON_DELAY_MS = 150;
/** Uma vez visível, o esqueleto fica ao menos isto (cinza → conteúdo → nada seria pior). */
export const SKELETON_MIN_MS = 300;

/** Esqueletos que estavam na tela quando o componente saiu: o que remonta logo depois (casca da sessão -> página) continua. */
const alive = new Map();
const REMOUNT_WINDOW_MS = 600;

/**
 * Fase de uma seção que espera dado:
 *  - "blank":    carregando há menos de 150 ms (contêiner com o tamanho final, sem barras);
 *  - "skeleton": barras visíveis;
 *  - "content":  dado na tela (sem animação: a carga foi rápida ou já estava pronto);
 *  - "enter":    dado na tela que acabou de substituir o esqueleto (entra com fade).
 */
export function useSkeletonGate(loading, key) {
  // `key` nomeia a seção: se ela remonta em menos de 600 ms com o esqueleto já visível (ou com a instância antiga
  // ainda montada: o React renderiza a nova ANTES de desmontar a antiga), não volta ao "blank".
  const inherited = loading && key ? alive.get(key) : undefined;
  const resume = inherited && (inherited.leftAt === null || performance.now() - inherited.leftAt < REMOUNT_WINDOW_MS) ? inherited : null;
  const [phase, setPhase] = useState(loading ? (resume ? "skeleton" : "blank") : "content");
  const shownAtRef = useRef(resume ? resume.since : null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  useEffect(
    () => () => {
      if (key && shownAtRef.current !== null && phaseRef.current === "skeleton") {
        alive.set(key, { since: shownAtRef.current, leftAt: performance.now() });
      }
    },
    [key],
  );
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
        if (key) alive.set(key, { since: shownAtRef.current, leftAt: null });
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
      if (key) alive.delete(key);
      setPhase("enter");
    }, left);
    return () => window.clearTimeout(id);
  }, [loading]);

  // Fase derivada no render: o primeiro quadro nunca é "content" com dado ausente, nem "blank" com dado pronto.
  if (loading && (phase === "content" || phase === "enter")) return "blank";
  if (!loading && phase === "blank") return "content";
  return phase;
}

/** Só para testes: esquece os esqueletos que "estavam na tela". */
export function clearSkeletonMemory() {
  alive.clear();
}
