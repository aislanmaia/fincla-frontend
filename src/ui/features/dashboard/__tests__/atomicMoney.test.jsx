/** @vitest-environment jsdom */
import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { atomicMoney } from "../atomicMoney.jsx";

afterEach(cleanup);

describe("atomicMoney", () => {
  it("cada valor vira um bloco nowrap e o texto não muda", () => {
    const text = "3 lançamentos · média de R$ 2.200.000 por lançamento, sem o +R$ 1.060.000,00 e −US$ 12,50";
    const { container } = render(<p>{atomicMoney(text)}</p>);
    expect(container.textContent).toBe(text);
    const atoms = [...container.querySelectorAll("span")].map((e) => e.textContent);
    expect(atoms).toEqual(["R$ 2.200.000", "+R$ 1.060.000,00", "−US$ 12,50"]);
    for (const el of container.querySelectorAll("span")) expect(el).toHaveStyle({ whiteSpace: "nowrap" });
  });

  it("texto sem dinheiro volta igual", () => {
    expect(atomicMoney("Novembro conta até o dia 30.")).toBe("Novembro conta até o dia 30.");
  });
});
