import React from "react";
import { T } from "../../tokens";
import { G } from "../../typography";

const WEEKDAYS = ["S", "T", "Q", "Q", "S", "S", "D"]; // segunda primeiro, como na prancha
const BLUE_TEXT = "#1D4ED8";

const pad2 = (n) => String(n).padStart(2, "0");
const ymdOf = (y, m, d) => `${y}-${pad2(m + 1)}-${pad2(d)}`;

function NavButton({ label, glyph, disabled, onClick }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      style={{
        width: 32,
        height: 32,
        padding: 0,
        border: 0,
        borderRadius: 10,
        background: "transparent",
        font: "600 18px Geist, system-ui, sans-serif",
        color: T.inkMid,
        opacity: disabled ? 0.35 : 1,
        cursor: disabled ? "default" : "pointer",
      }}
    >
      {glyph}
    </button>
  );
}

/**
 * Calendário de intervalo do seletor de período, no desenho da prancha final/seletor-de-periodo
 * (quadro 4): sem borda, "‹ setembro de 2026 ›", "S T Q Q S S D", dia 34 px, intervalo em azul
 * claro e pontas em azul cheio. Só desenha; quem decide o que o toque faz é o `PeriodRangePicker`.
 */
export function PeriodCalendar({ year, month, from, to, maxYmd, onDay, onHover, onPrev, onNext }) {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const nDays = new Date(year, month + 1, 0).getDate();
  const title = first.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const lo = from && to ? (from <= to ? from : to) : from;
  const hi = from && to ? (from <= to ? to : from) : from;
  const maxMonth = maxYmd.slice(0, 7);
  const canNext = `${year}-${pad2(month + 1)}` < maxMonth;

  const cells = [];
  for (let i = 0; i < lead; i += 1) cells.push(<span key={`b${i}`} />);
  for (let d = 1; d <= nDays; d += 1) {
    const ymd = ymdOf(year, month, d);
    const disabled = ymd > maxYmd;
    const inRange = lo && hi && ymd >= lo && ymd <= hi;
    const isStart = Boolean(lo) && ymd === lo;
    const isEnd = Boolean(hi) && ymd === hi;
    const edge = isStart || isEnd;
    cells.push(
      <button
        key={ymd}
        type="button"
        aria-label={ymd}
        aria-pressed={Boolean(inRange)}
        aria-disabled={disabled ? "true" : "false"}
        onClick={() => !disabled && onDay(ymd)}
        onMouseEnter={() => !disabled && onHover(ymd)}
        style={{
          ...G,
          height: 34,
          border: 0,
          padding: 0,
          background: edge ? T.blue : inRange ? T.blueLight : "transparent",
          color: edge ? "#FFFFFF" : inRange ? BLUE_TEXT : T.ink,
          borderRadius: isStart && isEnd ? 8 : isStart ? "8px 0px 0px 8px" : isEnd ? "0px 8px 8px 0px" : 0,
          font: `${edge ? 700 : 500} 13px Geist, system-ui, sans-serif`,
          opacity: disabled ? 0.35 : 1,
          cursor: disabled ? "default" : "pointer",
          WebkitTapHighlightColor: "transparent",
        }}
      >
        {d}
      </button>,
    );
  }

  return (
    <div onMouseLeave={() => onHover(null)} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 2px" }}>
        <NavButton label="Mês anterior" glyph="‹" onClick={onPrev} />
        <b data-testid="period-calendar-title" style={{ ...G, fontSize: 14, color: T.ink }}>{title}</b>
        <NavButton label="Próximo mês" glyph="›" disabled={!canNext} onClick={onNext} />
      </div>
      <div
        data-testid="period-calendar-weekdays"
        style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "2px 0", textAlign: "center" }}
      >
        {WEEKDAYS.map((w, i) => (
          <span key={i} style={{ ...G, fontSize: 11, fontWeight: 600, color: T.inkGhost, padding: "2px 0" }}>{w}</span>
        ))}
      </div>
      <div
        data-testid="period-calendar-days"
        style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "2px 0", textAlign: "center" }}
      >
        {cells}
      </div>
    </div>
  );
}
