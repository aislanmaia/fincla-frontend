import React, { useLayoutEffect, useRef } from "react";
import { readHeight, readShape, widthBucket, writeHeight, writeShape } from "../dashboard/dashboardShape.js";
import { shouldReserveFirstSteps, shouldShowFirstSteps } from "./firstStepsVisibility.js";

/**
 * O lugar do bloco "Primeiros passos" na Visão Geral: com o bloco visível, mede a altura dele e guarda por
 * organização e largura; enquanto a leitura que decide o bloco não voltou, reserva essa altura se na última visita
 * ele estava lá (assim a página não desce quando ele chega); com a leitura pronta e sem bloco, esquece a reserva.
 */
export function FirstStepsSlot({ organizationId, activeSegment, onboardingData, dismissed, probe, children }) {
  const ref = useRef(null);
  const visible = shouldShowFirstSteps({ activeSegment, onboardingData, dismissed, probe });
  const key = `first-steps:${widthBucket()}`;
  const reserve = shouldReserveFirstSteps({
    activeSegment, onboardingData, dismissed, probe,
    hasOrganization: Boolean(organizationId),
    hadFirstSteps: organizationId ? readShape(organizationId).hasFirstSteps : false,
    height: organizationId ? readHeight(organizationId, key) : 0,
  });
  useLayoutEffect(() => {
    if (!organizationId || activeSegment !== "dashboard") return;
    if (visible && ref.current) {
      writeHeight(organizationId, key, Math.round(ref.current.getBoundingClientRect().height));
      writeShape(organizationId, { hasFirstSteps: true });
    } else if (probe?.loaded && !visible && onboardingData) {
      writeShape(organizationId, { hasFirstSteps: false });
    }
  });
  if (visible) return <div ref={ref} data-testid="first-steps-slot" style={{ display: "flow-root" }}>{children}</div>;
  if (reserve) return <div data-testid="first-steps-reserve" aria-hidden="true" style={{ height: readHeight(organizationId, key) }} />;
  return null;
}
