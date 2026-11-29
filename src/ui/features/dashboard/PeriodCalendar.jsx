import React, { useEffect, useRef, useState } from "react";
import { T } from "../../tokens";
import { G } from "../../typography";
import { addLocalDays, parseLocalYmd, toIsoLocalDate } from "./dashboardDateRange.js";

const WEEKDAYS = ["S", "T", "Q", "Q", "S", "S", "D"]; // segunda primeiro, como na prancha
const WEEKDAY_NAMES = ["segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado", "domingo"];
const BLUE_TEXT = "#1D4ED8";
const SR_ONLY = { position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0 };
const KEY_STEP = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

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
 * claro e pontas em azul cheio. Só desenha e navega; quem decide o que o toque faz é o
 * `PeriodRangePicker`. Teclado: setas movem o foco de dia em dia e de semana em semana (trocando
 * de mês quando preciso), sem passar de hoje.
 */
export function PeriodCalendar({ year, month, from, to, maxYmd, onDay, onHover, onCursor }) {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const nDays = new Date(year, month + 1, 0).getDate();
  const title = first.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const lo = from && to ? (from <= to ? from : to) : from;
  const hi = from && to ? (from <= to ? to : from) : from;
  const monthKey = `${year}-${pad2(month + 1)}`;
  const canNext = monthKey < maxYmd.slice(0, 7);
  const days = useRef(null);
  const pendingFocus = useRef(null);
  const [focusYmd, setFocusYmd] = useState(null);

  useEffect(() => {
    if (!pendingFocus.current) return;
    days.current?.querySelector(`[data-ymd="${pendingFocus.current}"]`)?.focus();
    pendingFocus.current = null;
  }, [year, month]);

  const firstOfMonth = ymdOf(year, month, 1);
  const tabbable =
    focusYmd && focusYmd.startsWith(monthKey) && focusYmd <= maxYmd
      ? focusYmd
      : from && from.startsWith(monthKey) && from <= maxYmd
        ? from
        : firstOfMonth;

  const onKey = (e, ymd) => {
    const step = KEY_STEP[e.key];
    if (!step) return;
    e.preventDefault();
    const target = toIsoLocalDate(addLocalDays(parseLocalYmd(ymd), step));
    if (target > maxYmd) return;
    if (target.startsWith(monthKey)) {
      days.current?.querySelector(`[data-ymd="${target}"]`)?.focus();
      return;
    }
    pendingFocus.current = target;
    onCursor(Number(target.slice(0, 4)), Number(target.slice(5, 7)) - 1);
  };

  const shiftMonth = (d) => {
    const dt = new Date(year, month + d, 1);
    onCursor(dt.getFullYear(), dt.getMonth());
  };

  const cells = [];
  for (let i = 0; i < lead; i += 1) cells.push(<span key={`b${i}`} />);
  for (let d = 1; d <= nDays; d += 1) {
    const ymd = ymdOf(year, month, d);
    const disabled = ymd > maxYmd;
    const inRange = lo && hi && ymd >= lo && ymd <= hi;
    const isStart = Boolean(lo) && ymd === lo;
    const isEnd = Boolean(hi) && ymd === hi;
    const edge = isStart || isEnd;
    const long = new Date(year, month, d).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
    cells.push(
      <button
        key={ymd}
        type="button"
        data-ymd={ymd}
        tabIndex={ymd === tabbable ? 0 : -1}
        aria-label={`${long}${isStart && isEnd ? ", dia único" : isStart ? ", início" : isEnd ? ", fim" : ""}`}
        aria-pressed={Boolean(inRange)}
        aria-disabled={disabled ? "true" : "false"}
        onClick={() => !disabled && onDay(ymd)}
        onFocus={() => setFocusYmd(ymd)}
        onKeyDown={(e) => onKey(e, ymd)}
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
    <div onMouseLeave={() => onHover(null)} style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 2px" }}>
        <NavButton label="Mês anterior" glyph="‹" onClick={() => shiftMonth(-1)} />
        <b data-testid="period-calendar-title" style={{ ...G, fontSize: 14, color: T.ink }}>{title}</b>
        <NavButton label="Próximo mês" glyph="›" disabled={!canNext} onClick={() => shiftMonth(1)} />
      </div>
      <span data-testid="period-calendar-weekday-names" style={SR_ONLY}>{WEEKDAY_NAMES.join(", ")}</span>
      <div
        data-testid="period-calendar-weekdays"
        aria-hidden="true"
        style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "2px 0", textAlign: "center" }}
      >
        {WEEKDAYS.map((w, i) => (
          <span key={i} style={{ ...G, fontSize: 11, fontWeight: 600, color: T.inkGhost, padding: "2px 0" }}>{w}</span>
        ))}
      </div>
      <div
        ref={days}
        data-testid="period-calendar-days"
        style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "2px 0", textAlign: "center" }}
      >
        {cells}
      </div>
    </div>
  );
}
