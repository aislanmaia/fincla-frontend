// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ChoiceChip } from "../ChoiceChip.jsx";
import { smallTouchTargets } from "../../../test/touchTargets.js";

afterEach(cleanup);

const visual = () => screen.getByRole("button").firstChild;

describe("ChoiceChip", () => {
  it.each([32, 36])("visual de %i com alvo de 44 embutido, sem mudar a altura no layout", (height) => {
    render(<ChoiceChip label="Tudo" height={height} onClick={() => {}} />);
    const btn = screen.getByRole("button", { name: "Tudo" });
    expect([btn.style.height, btn.style.minHeight]).toEqual(["44px", "44px"]);
    expect(visual().style.height).toBe(`${height}px`);
    expect(btn.style.margin).toBe(`${-(44 - height) / 2}px 0px`);
    expect(smallTouchTargets(document.body)).toEqual([]);
  });

  it("padrão: T.surface, borda T.border, T.ink; aria-pressed false", () => {
    render(<ChoiceChip label="Tudo" onClick={() => {}} />);
    expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "false");
    const v = visual();
    expect([v.style.backgroundColor, v.style.borderColor, v.style.color]).toEqual(["rgb(255, 255, 255)", "rgb(226, 229, 234)", "rgb(15, 15, 13)"]);
  });

  it("selected (CC.05): fundo e borda T.ink, texto T.surface, aria-pressed true", () => {
    render(<ChoiceChip label="Tudo" selected onClick={() => {}} />);
    expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "true");
    const v = visual();
    expect([v.style.backgroundColor, v.style.borderColor, v.style.color]).toEqual(["rgb(15, 15, 13)", "rgb(15, 15, 13)", "rgb(255, 255, 255)"]);
  });

  it('tone="active" (CC.40): borda T.blue, fundo T.blueLight, texto T.blueDeep', () => {
    render(<ChoiceChip label="Pagas: últimas 6 ▾" tone="active" onClick={() => {}} />);
    const v = visual();
    expect([v.style.backgroundColor, v.style.borderColor, v.style.color]).toEqual(["rgb(239, 246, 255)", "rgb(37, 99, 235)", "rgb(29, 78, 216)"]);
  });

  it("clique e teclado (Enter/Espaço) chamam onClick; desabilitado não chama", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<ChoiceChip label="Tudo" onClick={onClick} />);
    await user.click(screen.getByRole("button"));
    screen.getByRole("button").focus();
    await user.keyboard("{Enter} ");
    expect(onClick).toHaveBeenCalledTimes(3);
    rerender(<ChoiceChip label="Tudo" onClick={onClick} disabled />);
    await user.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledTimes(3);
  });
});
