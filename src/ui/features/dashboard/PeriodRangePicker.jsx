import React, { useEffect, useState } from "react";
import { T } from "../../tokens";
import { G } from "../../typography";
import { RangeCalendarGrid } from "../../components/RangeCalendarGrid.jsx";
import { formatYmdToLocaleDisplay } from "../../data/transactionsAdapter.js";
import { parseBrDateLooseOnCommit, maskBrDateInput } from "../../components/localeDateInputParse.js";
import { APP_UI_LOCALE } from "../../appLocale.js";

const MIN_YMD = "2000-01-01";

/** Campo digitável de uma ponta (dd/mm/aaaa); confirma com Enter ou ao sair, e recusa data inválida ou futura. */
function DateField({ label, id, value, maxYmd, onCommit }) {
  const shown = value ? formatYmdToLocaleDisplay(value, APP_UI_LOCALE) : "";
  const [text, setText] = useState(shown);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    setText(shown);
    setInvalid(false);
  }, [shown]);
  const commit = () => {
    const r = parseBrDateLooseOnCommit(text, MIN_YMD, maxYmd);
    if (r.status !== "ok") {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    if (r.ymd !== value) onCommit(r.ymd);
  };
  return (
    <label style={{ ...G, display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: T.inkLight, minWidth: 0 }}>
      <span>{label}</span>
      <input
        id={id}
        aria-label={label}
        aria-invalid={invalid ? "true" : undefined}
        inputMode="numeric"
        placeholder="dd/mm/aaaa"
        value={text}
        onChange={(e) => setText(maskBrDateInput(e.target.value))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
        }}
        style={{
          ...G,
          height: 40,
          padding: "0 10px",
          border: `1px solid ${invalid ? T.red : "#D1D5DB"}`,
          borderRadius: 9,
          font: "500 14px Geist, system-ui, sans-serif",
          color: T.ink,
          background: T.surface,
          boxSizing: "border-box",
          minWidth: 0,
          width: "100%",
        }}
      />
    </label>
  );
}

/**
 * Intervalo livre do seletor de período: dois campos digitáveis e o calendário de intervalo
 * de produção (`RangeCalendarGrid`). O primeiro toque marca o início, o segundo o fim (se vier
 * antes, trocam de lugar); dias depois de hoje ficam desligados. O intervalo só muda ao fechar.
 */
export function PeriodRangePicker({ start, end, maxYmd, touch, onChange }) {
  const [draftStart, setDraftStart] = useState(null);
  const [hoverYmd, setHoverYmd] = useState(null);
  const [cursor, setCursor] = useState(() => ({ y: Number(end.slice(0, 4)), m: Number(end.slice(5, 7)) - 1 }));

  const fromYmd = draftStart ?? start;
  const toYmd = draftStart ? "" : end;

  const onDay = (ymd) => {
    if (ymd > maxYmd) return;
    if (!draftStart) {
      setDraftStart(ymd);
      return;
    }
    const [a, b] = draftStart <= ymd ? [draftStart, ymd] : [ymd, draftStart];
    setDraftStart(null);
    setHoverYmd(null);
    onChange({ start: a, end: b });
  };
  const typed = (which) => (ymd) => {
    setDraftStart(null);
    const [a, b] = which === "start" ? [ymd, end] : [start, ymd];
    onChange(a <= b ? { start: a, end: b } : { start: b, end: a });
  };
  const shift = (d) =>
    setCursor((c) => {
      const dt = new Date(c.y, c.m + d, 1);
      return { y: dt.getFullYear(), m: dt.getMonth() };
    });

  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <DateField id="period-start" label="Data inicial" value={fromYmd} maxYmd={maxYmd} onCommit={typed("start")} />
        <DateField id="period-end" label="Data final" value={draftStart ? "" : end} maxYmd={maxYmd} onCommit={typed("end")} />
      </div>
      <RangeCalendarGrid
        cursorYear={cursor.y}
        cursorMonth={cursor.m}
        monthCount={1}
        fromYmd={fromYmd}
        toYmd={toYmd}
        hoverYmd={draftStart ? hoverYmd : null}
        minYmd={MIN_YMD}
        maxYmd={maxYmd}
        locale={APP_UI_LOCALE}
        onDayClick={onDay}
        onDayHover={setHoverYmd}
        onPrevMonth={() => shift(-1)}
        onNextMonth={() => shift(1)}
        touch={touch}
      />
    </>
  );
}
