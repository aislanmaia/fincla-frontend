// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FirstStepsSlot } from "../FirstStepsSlot.jsx";
import { shouldReserveFirstSteps } from "../firstStepsVisibility.js";
import { readHeight, readShape, widthBucket } from "../../dashboard/dashboardShape.js";

const base = { activeSegment: "dashboard", onboardingData: { x: 1 }, dismissed: false };

describe("shouldReserveFirstSteps (regra pura)", () => {
  it("reserva só com a leitura ainda por vir, na Visão Geral, e com bloco + altura guardados", () => {
    const ok = { ...base, probe: { loaded: false }, hadFirstSteps: true, height: 66 };
    expect(shouldReserveFirstSteps(ok)).toBe(true);
    expect(shouldReserveFirstSteps({ ...ok, probe: { loaded: true } })).toBe(false); // a leitura voltou: manda a regra de visibilidade
    expect(shouldReserveFirstSteps({ ...ok, hadFirstSteps: false })).toBe(false); // na última visita não havia
    expect(shouldReserveFirstSteps({ ...ok, height: 0 })).toBe(false); // sem altura guardada não se inventa
    expect(shouldReserveFirstSteps({ ...ok, activeSegment: "transactions" })).toBe(false);
    expect(shouldReserveFirstSteps({ ...ok, dismissed: true })).toBe(false);
    expect(shouldReserveFirstSteps({ ...ok, onboardingData: null })).toBe(false); // sem organização nenhuma: não há bloco
    // Com organização ativa, `onboardingData` ainda nulo (o app o preenche depois do 1º quadro) é "não sei": vale a última visita.
    expect(shouldReserveFirstSteps({ ...ok, onboardingData: null, hasOrganization: true })).toBe(true);
    expect(shouldReserveFirstSteps({ ...ok, onboardingData: null, hasOrganization: true, hadFirstSteps: false })).toBe(false);
  });
});

describe("FirstStepsSlot", () => {
  beforeEach(() => localStorage.clear());
  afterEach(cleanup);
  const Child = () => <div data-testid="checklist">Primeiros passos</div>;

  it("bloco visível: guarda a altura medida e que ele existe; na visita seguinte, com a leitura por vir, reserva essa altura", () => {
    const rect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = () => ({ height: 66, width: 300, top: 0, left: 0, right: 300, bottom: 66 });
    try {
      const probe = { loaded: true, completedTx: false, completedBudget: false };
      const first = render(<FirstStepsSlot organizationId="o-fs" {...base} probe={probe}><Child /></FirstStepsSlot>);
      expect(screen.getByTestId("checklist")).toBeTruthy();
      expect(readHeight("o-fs", `first-steps:${widthBucket()}`)).toBe(66);
      expect(readShape("o-fs").hasFirstSteps).toBe(true);
      first.unmount();

      render(<FirstStepsSlot organizationId="o-fs" {...base} probe={{ loaded: false }}><Child /></FirstStepsSlot>);
      expect(screen.queryByTestId("checklist")).toBeNull(); // nunca "por padrão"
      expect(screen.getByTestId("first-steps-reserve").style.height).toBe("66px");
    } finally {
      HTMLElement.prototype.getBoundingClientRect = rect;
    }
  });

  it("a leitura voltou e o checklist está completo: a reserva some e a próxima visita não reserva", () => {
    localStorage.setItem("fincla:vg-shape:o-fs2", JSON.stringify({ hasFirstSteps: true }));
    const { rerender } = render(<FirstStepsSlot organizationId="o-fs2" {...base} probe={{ loaded: false }}><Child /></FirstStepsSlot>);
    rerender(<FirstStepsSlot organizationId="o-fs2" {...base} probe={{ loaded: true, completedTx: true, completedBudget: true }}><Child /></FirstStepsSlot>);
    expect(screen.queryByTestId("first-steps-reserve")).toBeNull();
    expect(readShape("o-fs2").hasFirstSteps).toBe(false);
  });
});
