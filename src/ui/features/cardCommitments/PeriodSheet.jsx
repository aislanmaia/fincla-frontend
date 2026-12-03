import { useEffect, useRef, useState } from "react";

import { AnchoredMenu } from "../../components/AnchoredMenu.jsx";
import { BottomSheet } from "../../components/BottomSheet.jsx";
import { ChoiceChip } from "../../components/ChoiceChip.jsx";
import { Btn } from "../../components/primitives.jsx";
import { RADIUS, SPACE, T, TOUCH_TARGET } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { addMonths, monthShort } from "../cards/model/format.js";
import { Strong } from "./CommitmentsCard.jsx";

const PANEL_W = 360; // tokens-ok: painel ancorado do período (T126)
const PAID = [{ value: "none", label: "Nenhuma" }, { value: 3, label: "3" }, { value: 6, label: "6" }, { value: 12, label: "12" }, { value: "all", label: "Desde o início" }, { value: "pick", label: "Escolher" }];
const FUTURE = [{ value: 3, label: "3" }, { value: 6, label: "6" }, { value: 12, label: "12" }, { value: 24, label: "24" }, { value: "last", label: "Até a última parcela" }, { value: "pick", label: "Escolher" }];
const select = { ...TYPE.rowName, minHeight: 36, padding: `0 ${SPACE[8]}px`, border: `1px solid ${T.border}`, borderRadius: RADIUS.control, background: T.surface, color: T.ink }; // tokens-ok: caixa De/Até

const choiceOf = (c) => (c && typeof c === "object" ? "pick" : c);

/** Month + year pair (the wheels of the phone become two selects here). */
function MonthYear({ name, value, years, onChange }) {
  return (
    <span style={{ display: "flex", flexDirection: "column", gap: SPACE[2], flex: 1 }}>
      <span style={{ ...TYPE.caption, color: T.inkLight }}>{name}</span>
      <span style={{ display: "flex", gap: SPACE[6] }}>
        <select aria-label={`${name}, mês`} value={value.month} style={select} onChange={(e) => onChange({ ...value, month: Number(e.target.value) })}>
          {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{monthShort(i + 1)}</option>)}
        </select>
        <select aria-label={`${name}, ano`} value={value.year} style={select} onChange={(e) => onChange({ ...value, year: Number(e.target.value) })}>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </span>
    </span>
  );
}

const WHEEL_ON = 600; // tokens-ok: escolhido na roda (CC.60)
const WHEEL_OFF = 400; // tokens-ok: item da roda
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

function WheelColumn({ label, options, selected, onPick, render }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.querySelector("[aria-selected='true']")?.scrollIntoView?.({ block: "center" }); }, [selected]);
  return (
    <div ref={ref} role="listbox" aria-label={label} style={{ flex: 1, height: 120, overflowY: "auto", scrollSnapType: "y mandatory", background: T.bg, borderRadius: RADIUS.control, padding: `${SPACE[4]}px 0`, display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE[4] }}>{/* tokens-ok: coluna da roda 120 (CC.60) */}
      {options.map((o) => (
        <button key={o} type="button" role="option" aria-selected={o === selected} onClick={() => onPick(o)}
          style={{ ...TYPE.rowTextSheet, flex: "none", minHeight: TOUCH_TARGET, padding: `${SPACE[4]}px ${SPACE[16]}px`, border: "none", borderRadius: RADIUS.option, scrollSnapAlign: "center", cursor: "pointer", background: o === selected ? T.border : "transparent", color: o === selected ? T.ink : T.inkGhost, fontWeight: o === selected ? WHEEL_ON : WHEEL_OFF }}>{render(o)}</button>
      ))}
    </div>
  );
}

/** The wheels of CC.60: months "jan…dez" and the years; a tap snaps the choice (the phone's version of the two selects). */
function Wheels({ value, years, name, onChange }) {
  return (
    <span style={{ display: "flex", gap: SPACE[8] }}>
      <WheelColumn label={`${name}, mês`} options={MONTHS} selected={value.month} render={monthShort} onPick={(month) => onChange({ ...value, month })} />
      <WheelColumn label={`${name}, ano`} options={years} selected={value.year} render={String} onPick={(year) => onChange({ ...value, year })} />
    </span>
  );
}

/**
 * CP.39 / CC.60 / T126: o painel "Período" ancorado no chip (computador). Os atalhos valem na hora; "Escolher" abre De/Até e vale
 * em "Ver N faturas". `paid` e `future` são as escolhas (número, "none"/"all"/"last", ou `{ from, to }`); `first` = a 1ª fatura que
 * o cartão tem (ou `null` se não sabemos), `current` = o mês corrente. Nunca deixa De antes da 1ª fatura nem Até passar de 24 meses.
 */
export function PeriodSheet({ anchorRef, paid, future, first, current, total, onPaid, onFuture, onReset, onClose, mobile = false, returnFocusTo = null }) {
  const [active, setActive] = useState("from");
  const [draftPaid, setDraftPaid] = useState(paid && typeof paid === "object" ? paid : { from: first ?? addMonths(current, -5), to: current });
  const [draftFuture, setDraftFuture] = useState(future && typeof future === "object" ? future : addMonths(current, 12));
  const [picking, setPicking] = useState({ paid: choiceOf(paid) === "pick", future: choiceOf(future) === "pick" });
  const firstYear = first?.year ?? current.year - 2;
  const paidYears = Array.from({ length: current.year - firstYear + 1 }, (_, i) => firstYear + i);
  const futureLimit = addMonths(current, 24);
  const futureYears = Array.from({ length: futureLimit.year - current.year + 1 }, (_, i) => current.year + i);
  const clampFrom = (v) => (first && (v.year * 12 + v.month < first.year * 12 + first.month) ? first : v);
  const group = (name, options, selected, onPick, key) => (
    <div role="group" aria-label={name} style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}>
      <b style={{ ...TYPE.chipValue, color: T.ink }}>{name}</b>
      <span style={{ display: "flex", flexWrap: "wrap", gap: SPACE[6] }}>
        {options.map((o) => (
          <ChoiceChip key={String(o.value)} height={mobile ? 36 : 32} label={o.label} selected={(o.value === "pick" ? picking[key] : choiceOf(selected) === o.value && !picking[key])}
            onClick={() => (o.value === "pick" ? setPicking((p) => ({ ...p, [key]: true })) : (setPicking((p) => ({ ...p, [key]: false })), onPick(o.value)))} />
        ))}
      </span>
    </div>
  );
  if (mobile) {
    const paidBoxes = picking.paid ? { from: draftPaid.from, to: draftPaid.to } : null;
    const activeValue = picking.paid && paidBoxes ? paidBoxes[active] : draftFuture;
    const setActiveValue = (v) => (picking.paid ? setDraftPaid((d) => ({ ...d, [active]: active === "from" ? clampFrom(v) : v })) : setDraftFuture(v.year * 12 + v.month > futureLimit.year * 12 + futureLimit.month ? futureLimit : v));
    const years = picking.paid ? paidYears : futureYears;
    const boxStyle = (on) => ({ flex: 1, display: "flex", flexDirection: "column", gap: SPACE[2], padding: `${SPACE[6]}px ${SPACE[12]}px`, borderRadius: RADIUS.control, border: `${on ? 2 : 1}px solid ${on ? T.blue : T.border}`, background: T.surface, textAlign: "left", cursor: "pointer", minHeight: TOUCH_TARGET });
    const box = (name, value, key) => (
      <button key={name} type="button" aria-label={`${name}, ${monthShort(value.month)}/${value.year}`} aria-pressed={active === key} onClick={() => setActive(key)} style={boxStyle(active === key)}>
        <span style={{ ...TYPE.caption, color: T.inkLight }}>{name}</span>
        <span style={{ ...TYPE.cardTitleMobile, color: T.ink }}>{`${monthShort(value.month)}/${value.year}`}</span>
      </button>
    );
    return (
      <BottomSheet native writes="change" title="Período" sheetHeight="740px" trapFocus returnFocusTo={returnFocusTo} testIdPrefix="period-sheet" onClose={onClose}>
        <div style={{ display: "flex", flexDirection: "column", gap: SPACE[8], minHeight: "100%", padding: `${SPACE[8]}px ${SPACE[16]}px ${SPACE[24]}px`, boxSizing: "border-box" }}>
          {group("Faturas já pagas", PAID, paid, onPaid, "paid")}
          {picking.paid ? (
            <>
              <span style={{ display: "flex", gap: SPACE[8] }}>{box("De", draftPaid.from, "from")}{box("Até", draftPaid.to, "to")}</span>
              <Wheels value={activeValue} years={years} name={active === "from" ? "De" : "Até"} onChange={setActiveValue} />
              {first ? <span style={{ ...TYPE.note, color: T.inkLight }}>{`Primeira fatura deste cartão: ${monthShort(first.month)}/${first.year}. Antes disso não há o que mostrar.`}</span> : null}
            </>
          ) : null}
          <div style={{ marginTop: SPACE[6] }}>{group("Faturas que vêm", FUTURE, future, onFuture, "future")}</div>
          {picking.future ? (
            <>
              <span style={{ display: "flex", gap: SPACE[8] }}>{box("Até", draftFuture, "to")}</span>
              {picking.paid ? null : <Wheels value={draftFuture} years={futureYears} name="Até" onChange={setActiveValue} />}
              <span style={{ ...TYPE.note, color: T.inkLight }}>{`De ${monthShort(addMonths(current, 1).month)}/${addMonths(current, 1).year} até `}<Strong>{`${monthShort(draftFuture.month)}/${draftFuture.year}`}</Strong>. No máximo 24 meses à frente.</span>
            </>
          ) : null}
          <span style={{ display: "flex", gap: SPACE[8], marginTop: "auto", paddingTop: SPACE[8] }}>
            <Btn variant="secondary" size="xl" style={{ flex: 1, ...TYPE.rowName }} onClick={() => { setPicking({ paid: false, future: false }); onReset(); }}>Voltar ao padrão</Btn>
            <Btn variant="dark" size="xl" style={{ flex: 1.4, ...TYPE.rowName }} onClick={() => { if (picking.paid) onPaid(draftPaid); if (picking.future) onFuture(draftFuture); onClose(); }}>{`Ver ${total} faturas`}</Btn>
          </span>
        </div>
      </BottomSheet>
    );
  }
  return (
    <AnchoredMenu anchorRef={anchorRef} onClose={onClose} width={PANEL_W} role="dialog" aria-label="Período" style={{ background: T.surface, borderRadius: RADIUS.panel, boxShadow: T.panel, padding: SPACE[16], display: "flex", flexDirection: "column", gap: SPACE[12] }}>
      <b style={{ ...TYPE.sheetTitle, color: T.ink }}>Período</b>
      {group("Faturas já pagas", PAID, paid, onPaid, "paid")}
      {picking.paid ? (
        <>
          <span style={{ display: "flex", gap: SPACE[8] }}>
            <MonthYear name="De" value={draftPaid.from} years={paidYears} onChange={(v) => setDraftPaid((d) => ({ ...d, from: clampFrom(v) }))} />
            <MonthYear name="Até" value={draftPaid.to} years={paidYears} onChange={(v) => setDraftPaid((d) => ({ ...d, to: v }))} />
          </span>
          {first ? <span style={{ ...TYPE.note, color: T.inkLight }}>{`Primeira fatura deste cartão: ${monthShort(first.month)}/${first.year}. Antes disso não há o que mostrar.`}</span> : null}
        </>
      ) : null}
      {group("Faturas que vêm", FUTURE, future, onFuture, "future")}
      {picking.future ? (
        <>
          <MonthYear name="Até" value={draftFuture} years={futureYears} onChange={(v) => setDraftFuture(v.year * 12 + v.month > futureLimit.year * 12 + futureLimit.month ? futureLimit : v)} />
          <span style={{ ...TYPE.note, color: T.inkLight }}>{`De ${monthShort(addMonths(current, 1).month)}/${addMonths(current, 1).year} até `}<Strong>{`${monthShort(draftFuture.month)}/${draftFuture.year}`}</Strong>. No máximo 24 meses à frente.</span>
        </>
      ) : null}
      <span style={{ display: "flex", gap: SPACE[8] }}>
        <Btn variant="secondary" size="xl" style={{ flex: 1 }} onClick={() => { setPicking({ paid: false, future: false }); onReset(); }}>Voltar ao padrão</Btn>
        <Btn variant="dark" size="xl" style={{ flex: 1.4 }} onClick={() => { if (picking.paid) onPaid(draftPaid); if (picking.future) onFuture(draftFuture); onClose(); }}>{`Ver ${total} faturas`}</Btn>
      </span>
    </AnchoredMenu>
  );
}
