/** @vitest-environment jsdom */
import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { HubDialog } from "./HubDialog.jsx";
import { CardFormSheet } from "../creditCards/CardFormSheet.jsx";

afterEach(cleanup);

/**
 * BUG-01 (mobile): the page content sits in a transformed/animated wrapper, which
 * becomes the containing block of `position: fixed` and traps a z-index 400 layer
 * BELOW the bottom tab bar (z 40, sibling). The dialogs must therefore be portaled
 * to `document.body`, outside the layout container.
 */
function expectPortaledToBody(container) {
  const dialog = screen.getByRole("dialog");
  expect(container.contains(dialog)).toBe(false);
  let layer = dialog;
  while (layer.parentElement && layer.parentElement !== document.body) layer = layer.parentElement;
  expect(layer.parentElement).toBe(document.body);
}

const noop = () => {};
const formProps = {
  open: true, isEdit: false, draftIssuer: "", setDraftIssuer: noop, draftName: "", setDraftName: noop,
  draftLast4: "", setDraftLast4: noop, draftBrand: "Visa", setDraftBrand: noop, draftLimit: "", setDraftLimit: noop,
  draftDueDay: "", setDraftDueDay: noop, draftClosingDay: "", setDraftClosingDay: noop, draftSuccess: false,
  saving: false, error: "", onSave: noop, onCancel: noop,
};

describe("card hub dialogs escape the layout stacking context", () => {
  for (const isMobile of [true, false]) {
    const label = isMobile ? "mobile" : "desktop";
    it(`CardFormSheet (${label}) is portaled to body`, () => {
      const { container } = render(<div style={{ transform: "translateY(0)" }}><CardFormSheet {...formProps} isMobile={isMobile} /></div>);
      expectPortaledToBody(container);
    });
    it(`HubDialog (${label}) is portaled to body`, () => {
      const { container } = render(<div style={{ transform: "translateY(0)" }}><HubDialog title="Notas" isMobile={isMobile} onClose={noop}>x</HubDialog></div>);
      expectPortaledToBody(container);
    });
  }
});
