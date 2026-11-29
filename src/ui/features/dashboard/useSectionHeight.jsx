import React, { useLayoutEffect, useMemo, useRef } from "react";
import { readHeight, widthBucket, writeHeight } from "./dashboardShape.js";

/**
 * Lembra a altura final de uma seção para o esqueleto da próxima visita ter a MESMA altura
 * (linhas que quebram em duas só se sabem depois do dado). `sentinel` vai dentro do Card
 * (`display: none`: não entra no flex nem na grade) e o Card é o pai dele.
 */
export function useSectionHeight(orgId, name, measure) {
  const ref = useRef(null);
  const key = `${name}:${widthBucket()}`;
  const minHeight = useMemo(() => readHeight(orgId, key), [orgId, key]);
  const lastRef = useRef(0);
  useLayoutEffect(() => {
    if (!measure || !orgId) return;
    const el = ref.current?.parentElement;
    if (!el) return;
    const h = Math.round(el.getBoundingClientRect().height);
    if (h > 0 && h !== lastRef.current) {
      lastRef.current = h;
      writeHeight(orgId, key, h);
    }
  });
  const sentinel = <span ref={ref} hidden aria-hidden="true" style={{ minWidth: 0 }} />;
  return { sentinel, minHeight: minHeight || undefined };
}
