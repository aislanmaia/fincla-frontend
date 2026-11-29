// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DashboardPeriodSelector } from "../DashboardPeriodSelector.jsx";

afterEach(cleanup);

// Hoje, como nas pranchas.
const TODAY = "2026-11-28";

const base = {
  isMobile: false,
  showArrows: true,
  todayYmd: TODAY,
  presetId: "este_mes",
  onPresetChange: () => {},
  customStart: "2026-11-01",
  customEnd: "2026-11-30",
  onCustomDatesChange: () => {},
};

function setup(over = {}) {
  const onPresetChange = vi.fn();
  const onCustomDatesChange = vi.fn();
  render(<DashboardPeriodSelector {...base} onPresetChange={onPresetChange} onCustomDatesChange={onCustomDatesChange} {...over} />);
  return { onPresetChange, onCustomDatesChange };
}

const trigger = () => screen.getByRole("button", { name: /Trocar período/ });

describe("DashboardPeriodSelector trigger (the badge)", () => {
  it("shows the shortcut name and the exact days with the state", () => {
    setup();
    expect(trigger()).toHaveTextContent("Este mês");
    expect(trigger()).toHaveTextContent("01/11 – 28/11 · em andamento");
  });

  it("says 'encerrado' for a past month", () => {
    setup({ presetId: "mes_passado" });
    expect(trigger()).toHaveTextContent("Mês passado");
    expect(trigger()).toHaveTextContent("01/10 – 31/10 · encerrado");
  });

  it("uses 'Período…' for a free range and the month name for a whole custom month", () => {
    const { unmount } = render(
      <DashboardPeriodSelector {...base} presetId="personalizado" customStart="2026-09-12" customEnd="2026-10-03" />,
    );
    const btns = screen.getAllByRole("button", { name: /Trocar período/ });
    expect(btns[0]).toHaveTextContent("Período…");
    expect(btns[0]).toHaveTextContent("12/09 – 03/10 · encerrado");
    unmount();
    render(<DashboardPeriodSelector {...base} presetId="personalizado" customStart="2026-09-01" customEnd="2026-09-30" />);
    expect(trigger()).toHaveTextContent("Setembro");
    expect(trigger()).toHaveTextContent("01/09 – 30/09 · encerrado");
  });

  it("names the current month cut at today after the arrows ('Novembro', not 'Este mês')", () => {
    setup({ presetId: "personalizado", customStart: "2026-11-01", customEnd: "2026-11-28" });
    expect(trigger()).toHaveTextContent("Novembro");
    expect(trigger()).toHaveTextContent("01/11 – 28/11 · em andamento");
  });

  it("compact mode keeps only the title, because the caller shows the range next to it", () => {
    setup({ presetId: "personalizado", customStart: "2025-11-04", customEnd: "2026-11-04", compact: true });
    const compactTrigger = screen.getByRole("button", { expanded: false });
    expect(compactTrigger.textContent).toBe("Período…");
    expect(compactTrigger.style.minHeight).toBe("32px");
    expect(screen.queryByRole("button", { name: "Período anterior" })).toBeNull();
  });
});

describe("DashboardPeriodSelector arrows", () => {
  it("› is off when the period ends today and ‹ is on", () => {
    setup();
    expect(screen.getByRole("button", { name: /Próximo período/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Período anterior" })).toBeEnabled();
  });

  it("‹ on 'Este mês' goes to the whole of October and does not open the panel", () => {
    const { onPresetChange, onCustomDatesChange } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Período anterior" }));
    expect(onPresetChange).toHaveBeenCalledWith("personalizado");
    expect(onCustomDatesChange).toHaveBeenCalledWith({ start: "2026-10-01", end: "2026-10-31" });
    expect(screen.queryByRole("tab", { name: "Predefinido" })).toBeNull();
  });

  it("› from October lands on the current month as a custom range (the label then names the month)", () => {
    const { onPresetChange, onCustomDatesChange } = setup({ presetId: "mes_passado" });
    fireEvent.click(screen.getByRole("button", { name: /Próximo período/ }));
    expect(onPresetChange).toHaveBeenCalledWith("personalizado");
    expect(onCustomDatesChange).toHaveBeenCalledWith({ start: "2026-11-01", end: "2026-11-28" });
  });

  it("walks a 19-day custom range 19 days back", () => {
    const { onPresetChange, onCustomDatesChange } = setup({
      presetId: "personalizado", customStart: "2026-09-12", customEnd: "2026-09-30",
    });
    fireEvent.click(screen.getByRole("button", { name: "Período anterior" }));
    expect(onPresetChange).toHaveBeenCalledWith("personalizado");
    expect(onCustomDatesChange).toHaveBeenCalledWith({ start: "2026-08-24", end: "2026-09-11" });
  });
});

describe("DashboardPeriodSelector panel", () => {
  it("lists each shortcut with the dates it will use, in order", () => {
    setup({ presetId: "mes_passado" });
    fireEvent.click(trigger());
    const rows = screen.getAllByRole("menuitemradio").map((r) => r.textContent);
    expect(rows).toEqual([
      "Este mês01/11 – 28/11 · em andamento",
      "Mês passado01/10 – 31/10",
      "30 dias30/10 – 28/11",
      "3 meses01/09 – 28/11",
      "6 meses01/06 – 28/11",
      "12 meses01/12/25 – 28/11",
      "Ano (YTD)01/01 – 28/11",
    ]);
  });

  it("picking a shortcut keeps its data window and stores the visible dates as the custom range", () => {
    const { onPresetChange, onCustomDatesChange } = setup({ presetId: "mes_passado" });
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("menuitemradio", { name: /30 dias/ }));
    expect(onPresetChange).toHaveBeenCalledWith("ultimos_30");
    expect(onCustomDatesChange).toHaveBeenCalledWith({ start: "2026-10-30", end: "2026-11-28" });
  });

  it("the Personalizado tab ends with how many days, the state and the day of the balance", () => {
    setup({ presetId: "personalizado", customStart: "2026-09-12", customEnd: "2026-09-30" });
    fireEvent.click(trigger());
    const panel = screen.getByRole("tabpanel", { name: "Personalizado" });
    expect(within(panel).getByTestId("period-footer")).toHaveTextContent("19 dias · encerrado · saldo em 30/09");
  });

  it("the Personalizado fields show the dates the badge shows, not the end of the month behind 'Este mês'", () => {
    setup();
    fireEvent.click(trigger());
    expect(screen.getByDisplayValue("01/11/2026")).toBeTruthy();
    expect(screen.getByDisplayValue("28/11/2026")).toBeTruthy();
    expect(screen.queryByDisplayValue("30/11/2026")).toBeNull();
  });

  describe("Personalizado calendar (first tap = start, second = end, future days off)", () => {
    const openCustom = (over = {}) => {
      const r = setup({ presetId: "personalizado", customStart: "2026-09-12", customEnd: "2026-09-30", ...over });
      fireEvent.click(trigger());
      return r;
    };
    const day = (ymd) => screen.getByRole("button", { name: new RegExp(`^${ymd}`) });

    it("shows the month of the range with typed fields for both ends", () => {
      openCustom();
      expect(screen.getByLabelText("Data inicial")).toHaveValue("12/09/2026");
      expect(screen.getByLabelText("Data final")).toHaveValue("30/09/2026");
      expect(day("2026-09-12")).toBeTruthy();
    });

    it("draws the calendar as the board does: month title, Monday-first weekdays, plain day numbers, blue ends", () => {
      openCustom();
      expect(screen.getByTestId("period-calendar-title")).toHaveTextContent("setembro de 2026");
      expect(screen.getByTestId("period-calendar-weekdays").textContent).toBe("STQQSSD");
      // 01/09/2026 é terça: a segunda célula da primeira semana (a primeira é vazia).
      const cells = [...screen.getByTestId("period-calendar-days").children];
      expect(cells[0].textContent).toBe("");
      expect(cells[1]).toBe(day("2026-09-01"));
      // número puro, sem as marcas "de" / "até"
      expect(day("2026-09-12").textContent).toBe("12");
      expect(day("2026-09-30").textContent).toBe("30");
      // início e fim em azul cheio com o canto arredondado só do lado de fora; o meio em azul claro
      expect(day("2026-09-12").style.background).toBe("rgb(37, 99, 235)");
      expect(day("2026-09-12").style.borderRadius).toBe("8px 0px 0px 8px");
      expect(day("2026-09-30").style.background).toBe("rgb(37, 99, 235)");
      expect(day("2026-09-30").style.borderRadius).toBe("0px 8px 8px 0px");
      expect(day("2026-09-20").style.background).toBe("rgb(239, 246, 255)");
      expect(day("2026-09-05").style.background).toBe("transparent");
    });

    it("the first tap only marks the start; the second closes the range", () => {
      const { onPresetChange, onCustomDatesChange } = openCustom();
      fireEvent.click(day("2026-09-03"));
      expect(onCustomDatesChange).not.toHaveBeenCalled();
      expect(screen.getByLabelText("Data inicial")).toHaveValue("03/09/2026");
      fireEvent.click(day("2026-09-10"));
      expect(onPresetChange).toHaveBeenCalledWith("personalizado");
      expect(onCustomDatesChange).toHaveBeenCalledWith({ start: "2026-09-03", end: "2026-09-10" });
    });

    it("a second tap before the first swaps them", () => {
      const { onCustomDatesChange } = openCustom();
      fireEvent.click(day("2026-09-20"));
      fireEvent.click(day("2026-09-05"));
      expect(onCustomDatesChange).toHaveBeenCalledWith({ start: "2026-09-05", end: "2026-09-20" });
    });

    it("turns future days off", () => {
      const { onCustomDatesChange } = openCustom({ customStart: "2026-11-10", customEnd: "2026-11-20" });
      expect(day("2026-11-28")).toHaveAttribute("aria-disabled", "false");
      expect(day("2026-11-29")).toHaveAttribute("aria-disabled", "true");
      fireEvent.click(day("2026-11-29"));
      expect(onCustomDatesChange).not.toHaveBeenCalled();
    });

    it("commits a typed date on Enter and refuses a future one", () => {
      const { onCustomDatesChange } = openCustom();
      const end = screen.getByLabelText("Data final");
      fireEvent.change(end, { target: { value: "20/09/2026" } });
      fireEvent.keyDown(end, { key: "Enter" });
      expect(onCustomDatesChange).toHaveBeenLastCalledWith({ start: "2026-09-12", end: "2026-09-20" });
      onCustomDatesChange.mockClear();
      fireEvent.change(end, { target: { value: "05/12/2026" } });
      fireEvent.keyDown(end, { key: "Enter" });
      expect(onCustomDatesChange).not.toHaveBeenCalled();
      expect(end).toHaveAttribute("aria-invalid", "true");
    });
  });
});
