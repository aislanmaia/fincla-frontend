// @vitest-environment jsdom
import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { FocusedInvoiceCard } from "../FocusedInvoiceCard.jsx";

describe("home while the card list is loading (Owner 04/12)", () => {
  it("the focused invoice card renders its skeleton without a card", () => {
    render(<FocusedInvoiceCard state="loading" card={null} view={null} today="2026-12-04" />);
    const panel = screen.getByLabelText("Fatura do cartão em foco");
    expect(panel).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
