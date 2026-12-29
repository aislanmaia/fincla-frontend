// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { CARD_COLOR_CHOICES } from "../../../api/cardColor.ts";
import { CardColorPicker } from "./CardColorPicker.jsx";

afterEach(() => cleanup());

describe("CardColorPicker", () => {
  it("lists the palette, marks the current color and reports the choice", async () => {
    const onChange = vi.fn();
    render(<CardColorPicker value={CARD_COLOR_CHOICES[1].hex} onChange={onChange} />);
    expect(screen.getAllByRole("radio")).toHaveLength(CARD_COLOR_CHOICES.length);
    expect(screen.getByRole("radio", { name: "Cor Azul" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Cor Roxo" })).not.toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: "Cor Roxo" }));
    expect(onChange).toHaveBeenCalledWith(CARD_COLOR_CHOICES[0].hex);
  });
  it("shows a color outside the palette as an extra, checked swatch", () => {
    render(<CardColorPicker value="#123456" onChange={() => {}} />);
    expect(screen.getAllByRole("radio")).toHaveLength(CARD_COLOR_CHOICES.length + 1);
    expect(screen.getByRole("radio", { name: "Cor Personalizada" })).toBeChecked();
  });
});
