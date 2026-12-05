import { useEffect, useState } from "react";

/**
 * `[ref, width]`: `ref` é um ref de callback (o elemento pode montar depois do componente: esqueleto → gráfico) e `width` a largura
 * em px, acompanhando o redimensionamento. `null` = ainda não medida (sem `ResizeObserver`, p. ex. jsdom): quem usa mostra tudo inteiro.
 */
export function useElementWidth() {
  const [el, ref] = useState(null);
  const [width, setWidth] = useState(null);
  useEffect(() => {
    if (!el || typeof ResizeObserver !== "function") return undefined;
    const ro = new ResizeObserver((entries) => {
      const w = entries?.[0]?.contentRect?.width ?? el.clientWidth;
      setWidth(w > 0 ? w : null);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [ref, width];
}
