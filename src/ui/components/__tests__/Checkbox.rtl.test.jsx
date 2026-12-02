// @vitest-environment jsdom
import React, { useState } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Checkbox } from "../Checkbox.jsx";
import { smallTouchTargets } from "../../../test/touchTargets.js";

afterEach(cleanup);

function Host({ onChange = () => {}, ...props }) {
  const [checked, setChecked] = useState(false);
  return <Checkbox checked={checked} onChange={(v) => { setChecked(v); onChange(v); }} {...props} />;
}

describe("Checkbox", () => {
  it("é um checkbox com o rótulo como nome; clicar no rótulo marca", async () => {
    const onChange = vi.fn();
    render(<Host label="Uso pouco" onChange={onChange} />);
    expect(screen.getByRole("checkbox", { name: "Uso pouco" })).not.toBeChecked();
    await userEvent.click(screen.getByText("Uso pouco"));
    expect(screen.getByRole("checkbox", { name: "Uso pouco" })).toBeChecked();
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("teclado: Espaço marca e desmarca", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Host label="Uso pouco" onChange={onChange} />);
    await user.tab();
    await user.keyboard(" ");
    await user.keyboard(" ");
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([true, false]);
  });

  it("sem rótulo, o nome vem de ariaLabel", () => {
    render(<Host ariaLabel="Selecionar Mercado" size={22} />);
    expect(screen.getByRole("checkbox", { name: "Selecionar Mercado" })).toBeInTheDocument();
  });

  it("desabilitado não muda", async () => {
    const onChange = vi.fn();
    render(<Checkbox checked={false} onChange={onChange} label="Uso pouco" disabled />);
    await userEvent.click(screen.getByText("Uso pouco"));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("checkbox")).toBeDisabled();
  });

  it.each([[16, "rgb(15, 15, 13)"], [22, "rgb(37, 99, 235)"]])("tamanho %i: caixa quadrada, RADIUS.sm; marcada com a cor do papel", async (size, fill) => {
    const { container } = render(<Host label="x" size={size} />);
    const box = () => container.querySelector("span[aria-hidden='true']");
    expect([box().style.width, box().style.height, box().style.borderRadius]).toEqual([`${size}px`, `${size}px`, "4px"]);
    expect(box().style.border).toContain("1.5px");
    expect(box().style.borderColor).toBe("rgb(156, 163, 175)"); // T.inkFaint, desmarcada
    await userEvent.click(screen.getByRole("checkbox"));
    expect([box().style.backgroundColor, box().style.borderColor]).toEqual([fill, fill]);
    expect(box().querySelector("svg")).not.toBeNull();
  });

  it("alvo de 44 mesmo com caixa de 16 ou 22", () => {
    render(<div><Checkbox checked={false} onChange={() => {}} label="a" size={16} /><Checkbox checked={false} onChange={() => {}} ariaLabel="b" size={22} /></div>);
    expect(smallTouchTargets(document.body)).toEqual([]);
  });
});
