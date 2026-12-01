import { useLayoutEffect } from "react";

const live = new Map();

/**
 * Coloca uma regra CSS no <head> (uma cópia por `id`, com contagem de uso) em vez de um <style> dentro do card:
 * o texto do card (leitores de tela, busca, testes) fica só com o que o usuário lê. A regra entra antes da pintura.
 */
export function useHeadStyle(id, css) {
  useLayoutEffect(() => {
    if (typeof document === "undefined") return undefined;
    let entry = live.get(id);
    if (!entry) {
      const el = document.createElement("style");
      el.setAttribute("data-vg-style", id);
      el.textContent = css;
      document.head.appendChild(el);
      entry = { el, n: 0 };
      live.set(id, entry);
    }
    entry.n += 1;
    return () => {
      entry.n -= 1;
      if (entry.n === 0) {
        entry.el.remove();
        live.delete(id);
      }
    };
  }, [id, css]);
}
