/** @vitest-environment jsdom */

import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { AlertsDrawer } from "../AlertsDrawer.jsx";

afterEach(cleanup);

const URGENT = { id: "a1", level: "urgent", type: "budget_exceeded", category: { tag_id: "t1", name: "Delivery" }, budget: { limit: 100, spent: 240, over_by: 140, usage_percent: 240, days_remaining: 10, per_day: 0 } };
const RESPONSE = { as_of_date: "2026-11-20", counts: { urgent: 1, attention: 0, on_track: 0 }, highest_budget_usage_percent: null, alerts: [URGENT] };

function open(props = {}) {
  const onSelect = vi.fn();
  const onClose = vi.fn();
  render(<AlertsDrawer response={RESPONSE} alertId={null} isMobile onSelect={onSelect} onClose={onClose} onNav={vi.fn()} {...props} />);
  return { onSelect, onClose };
}

describe("AlertsDrawer on the phone", () => {
  it("the list is the Nova-transação shell: left title, hint under it, grey ✕ named Fechar", () => {
    open();
    const sheet = screen.getByRole("dialog", { name: "Avisos de novembro" });
    expect(within(sheet).getByRole("heading", { name: "Avisos de novembro" }).style.fontWeight).toBe("800");
    expect(within(sheet).getByRole("button", { name: "Fechar" }).firstElementChild.style.borderRadius).toBe("9px");
    const hints = within(sheet).getAllByText("Toque num aviso para ver o detalhe");
    expect(hints).toHaveLength(1);
    expect(hints[0].style.textAlign).toBe("");
    expect(sheet.style.borderRadius).toBe("24px 24px 0 0");
    expect(sheet.style.height).toBe("");
  });

  it("the detail grows to the whole screen, with '‹ Avisos' and 'Aviso' in one bar and no second back button", () => {
    const { onSelect } = open({ alertId: "a1" });
    const sheet = screen.getByRole("dialog");
    expect(sheet.style.height).toContain("100dvh");
    expect(within(sheet).getByRole("heading", { name: "Aviso" })).toBeTruthy();
    const backs = within(sheet).getAllByRole("button", { name: /Avisos/ });
    expect(backs).toHaveLength(1);
    fireEvent.click(backs[0]);
    expect(onSelect).toHaveBeenCalledWith(null);
    // O ✕ do casco único fica também no detalhe; o "voltar" continua sendo só o "‹ Avisos".
    expect(within(sheet).getAllByRole("button", { name: "Fechar" })).toHaveLength(1);
  });

  it("on the phone the level chip in the detail is a small pill, not a full-width bar", () => {
    open({ alertId: "a1" });
    const chip = within(screen.getByTestId("alert-detail")).getByText("Urgente");
    expect(chip.style.minWidth).not.toBe("100%");
    expect(chip.parentElement.style.alignSelf).toBe("flex-start");
  });

  it("on the desktop the drawer keeps its own back button inside the content", () => {
    open({ isMobile: false, alertId: "a1" });
    expect(screen.getByTestId("alert-detail")).toBeTruthy();
    expect(within(screen.getByTestId("alert-detail")).getByRole("button", { name: /Avisos/ })).toBeTruthy();
  });
});
