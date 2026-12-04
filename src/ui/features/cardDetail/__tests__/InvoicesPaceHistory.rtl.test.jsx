// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";

import { clearRequestMemory } from "../../cards/model/hooks/requestKey.js";
import { installHttp } from "../../cards/model/hooks/__tests__/httpDouble.js";
import { CardDetailFrame } from "../CardDetailPage.jsx";
import { ORG, PUB, TODAY_DATE, historyWire, money, ok, routesFor } from "./cardDetailFixture.js";

// BUG-04 (seam): the previous invoice's installments reach the "Velocidade de gasto" through the invoices history
// request (include_commitments=true), exactly as the App mounts the screen. The double answers `installments_amount`
// ONLY when the request asks for it, like the real API.
let http;
beforeEach(() => { clearRequestMemory(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(TODAY_DATE); });
afterEach(() => { cleanup(); http?.uninstall(); vi.useRealTimers(); });

const history = (octInstallments) => {
  const wire = historyWire();
  return { ...wire, monthly_data: wire.monthly_data.map((r) => (r.month === 10 ? { ...r, installments_amount: octInstallments } : r)) };
};
function mount(octInstallments) {
  const hist = history(octInstallments);
  const withCommitments = { ...hist, monthly_data: hist.monthly_data };
  const withoutCommitments = { ...hist, monthly_data: hist.monthly_data.map(({ installments_amount, ...rest }) => rest) };
  const routes = [
    { method: "GET", match: /\/invoices\/history$/, reply: (call) => ok(call.params.include_commitments ? withCommitments : withoutCommitments) },
    ...routesFor(),
  ];
  http = installHttp(routes);
  render(<CardDetailFrame cardPublicId={PUB} tab="invoices" year={2026} month={11} navigate={vi.fn()} isMobile={false} organizationId={ORG}
    onReconcileInvoice={vi.fn()} onNewItem={vi.fn()} onNewCardRefund={vi.fn()} />);
}
const text = (el) => el.textContent.replace(/ /g, " ");
const SCALE = (240 - 16 - 28); // viewBox px between the baseline and the top of the plot

async function paceBlock() {
  const block = await screen.findByTestId("pace-block");
  await within(block).findByTestId("spending-pace");
  await vi.waitFor(() => expect(text(block)).toContain("a mais que outubro"));
  return block;
}
/** Vertical gap, in reais, between the drawn lines on the day of "hoje" (day 28), read from the SVG itself. */
function drawnGap(block) {
  const paths = [...block.querySelectorAll("path")];
  const prev = paths.find((p) => p.getAttribute("stroke-width") === "2").getAttribute("d");
  const currentY = Number(block.querySelector("circle").getAttribute("cy"));
  const prevY = [...prev.matchAll(/V(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]))[1]; // 3rd point of the previous line (day 1, 10, 28, 30) = day 28
  return { raw: prevY - currentY };
}

describe("Faturas: Velocidade de gasto lê as parcelas da fatura anterior do histórico", () => {
  it("o pedido do histórico sai com include_commitments=true, e a tela diz +R$ 473,95 com o desenho no mesmo valor", async () => {
    mount(money(764.07));
    const block = await paceBlock();
    const call = http.calls.find((c) => /\/invoices\/history$/.test(c.path));
    expect(call.params.include_commitments).toBe(true);
    expect(text(block)).toContain("Até hoje, R$ 473,95 a mais que outubro no mesmo ponto do ciclo.");
    expect(text(block)).toContain("começa nos R$ 764,07 de parcelas já garantidas");
    // gap on screen = gap in the text: 473,95 of a 1.638,25 plot
    expect(drawnGap(block).raw / SCALE).toBeCloseTo(473.95 / 1638.25, 3);
  });

  it("o valor das parcelas da anterior vem mesmo do histórico: com R$ 500,00 no lugar, texto e desenho mudam juntos (+R$ 738,02)", async () => {
    mount(money(500));
    const block = await paceBlock();
    await vi.waitFor(() => expect(text(block)).toContain("R$ 738,02 a mais que outubro"));
    // previous shifted by 500 (400,23 + 500 = 900,23) against 1.638,25 → 738,02; the plot max stays 1.638,25
    expect(drawnGap(block).raw / SCALE).toBeCloseTo(738.02 / 1638.25, 3);
  });
});
