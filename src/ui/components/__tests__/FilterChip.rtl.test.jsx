// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FilterChip } from "../FilterChip.jsx";
import { smallTouchTargets } from "../../../test/touchTargets.js";

afterEach(cleanup);

describe("FilterChip", () => {
  it('o ✕ se chama "Remover filtro {label}" e chama onRemove', async () => {
    const onRemove = vi.fn();
    render(<FilterChip label="Alimentação" swatchColor="#F59E0B" onRemove={onRemove} />);
    await userEvent.click(screen.getByRole("button", { name: "Remover filtro Alimentação" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("o ✕ funciona pelo teclado", async () => {
    const onRemove = vi.fn();
    const user = userEvent.setup();
    render(<FilterChip label="Semana 24–30/11" onRemove={onRemove} />);
    await user.tab();
    expect(screen.getByRole("button", { name: "Remover filtro Semana 24–30/11" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("quadradinho 8×8 na cor da categoria; sem swatchColor não há quadradinho; null usa T.categoryNeutral", () => {
    const { container, rerender } = render(<FilterChip label="Lazer" swatchColor="#7C3AED" onRemove={() => {}} />);
    const swatch = () => container.querySelector("span[aria-hidden='true']");
    expect([swatch().style.width, swatch().style.height, swatch().style.backgroundColor]).toEqual(["8px", "8px", "rgb(124, 58, 237)"]);
    rerender(<FilterChip label="Semana" onRemove={() => {}} />);
    expect(container.querySelector("span[style*='background: rgb(107, 114, 128)']")).toBeNull();
    expect(container.querySelectorAll("span[aria-hidden='true']")).toHaveLength(1); // só o disco do ✕
    rerender(<FilterChip label="Sem cor" swatchColor={null} onRemove={() => {}} />);
    expect(swatch().style.backgroundColor).toBe("rgb(107, 114, 128)");
  });

  it("neutro: T.surface, borda T.borderHov, T.ink, 32 de altura", () => {
    const { container } = render(<FilterChip label="Lazer" swatchColor="#7C3AED" onRemove={() => {}} />);
    const chip = container.firstChild;
    expect([chip.style.height, chip.style.borderColor, chip.style.color, chip.style.backgroundColor]).toEqual(["32px", "rgb(209, 213, 219)", "rgb(15, 15, 13)", "rgb(255, 255, 255)"]);
  });

  it("celular: ✕ de 20 dentro de alvo de 44; computador: ✕ de 18", () => {
    const { rerender } = render(<FilterChip label="Lazer" onRemove={() => {}} isMobile />);
    const x = () => screen.getByRole("button", { name: "Remover filtro Lazer" });
    expect([x().style.width, x().style.height]).toEqual(["44px", "44px"]);
    expect([x().firstChild.style.width, x().firstChild.style.height]).toEqual(["20px", "20px"]);
    expect(smallTouchTargets(document.body)).toEqual([]);
    rerender(<FilterChip label="Lazer" onRemove={() => {}} />);
    expect([x().firstChild.style.width, x().firstChild.style.height]).toEqual(["18px", "18px"]);
  });
});
