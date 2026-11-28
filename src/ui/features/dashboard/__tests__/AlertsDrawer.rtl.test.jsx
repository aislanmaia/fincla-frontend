/** @vitest-environment jsdom */

import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { AlertsDrawer } from "../AlertsDrawer.jsx";

afterEach(cleanup);

const URGENT = { id: "a1", level: "urgent", type: "budget_exceeded", category: { tag_id: "t1", name: "Delivery" }, budget: { limit: 100, spent: 240, over_by: 140, usage_percent: 240 } };

function open(response) {
  render(<AlertsDrawer response={response} alertId={null} isMobile={false} onSelect={vi.fn()} onClose={vi.fn()} onNav={vi.fn()} />);
}

describe("AlertsDrawer — positivo da lista", () => {
  it("com só um aviso Urgente, não afirma que nada pede atenção", () => {
    open({ as_of_date: "2026-04-15", counts: { urgent: 1, attention: 0, on_track: 0 }, highest_budget_usage_percent: null, alerts: [URGENT] });
    expect(screen.queryByText("Nada pede atenção hoje")).toBeNull();
    expect(screen.queryByTestId("alerts-group-on_track")).toBeNull();
  });

  it("sem Urgente nem Atenção, mostra o positivo", () => {
    open({ as_of_date: "2026-04-15", counts: { urgent: 0, attention: 0, on_track: 0 }, highest_budget_usage_percent: null, alerts: [] });
    expect(screen.getByText("Nada pede atenção hoje")).toBeInTheDocument();
  });
});
