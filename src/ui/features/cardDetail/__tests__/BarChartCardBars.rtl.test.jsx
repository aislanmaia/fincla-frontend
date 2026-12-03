// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { BarChartCard } from "../BarChartCard.jsx";

afterEach(cleanup);
const bars = [
  { key: "a", label: "set", valueText: "R$ 50", heightPct: 50, color: "#7C3AED", selected: false, ariaLabel: "a" },
  { key: "b", label: "out", valueText: "R$ 100", heightPct: 100, color: "#7C3AED", selected: true, ariaLabel: "b" },
  { key: "c", label: "nov", valueText: "R$ 0", heightPct: 0, color: "#7C3AED", selected: false, ariaLabel: "c" },
];

describe("<BarChartCard>: 56/34 é largura máxima; a altura é proporcional à área", () => {
  it("computador: maxWidth 56, a maior barra a 100% da região, a metade a 50%, zero sem altura", () => {
    render(<BarChartCard bars={bars} area={190} onPick={() => {}} />);
    const fills = screen.getAllByTestId("chart-bar-fill");
    expect(fills.map((f) => f.style.maxWidth)).toEqual(["56px", "56px", "56px"]);
    expect(fills.map((f) => f.style.height)).toEqual(["50%", "100%", "0%"]);
    expect(fills[2].style.minHeight).toBe("0px");
    expect(screen.getByRole("group").style.height).toBe("190px");
  });

  it("celular (folha): maxWidth 34, área 120, gap 6", () => {
    render(<BarChartCard bars={bars} area={190} compact onPick={() => {}} />);
    expect(screen.getAllByTestId("chart-bar-fill").every((f) => f.style.maxWidth === "34px")).toBe(true);
    expect(screen.getByRole("group").style.height).toBe("120px");
    expect(screen.getByRole("group").style.gap).toBe("6px");
  });
});
