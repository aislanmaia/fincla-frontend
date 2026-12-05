import { useId, useRef, useState } from "react";
import { Search } from "lucide-react";

import { AnchoredMenu } from "../../components/AnchoredMenu.jsx";
import { CONTROL_H, RADIUS, SIZE, SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { monthName } from "../cards/model/format.js";

/** `fc_kind` da URL: o recorte por tipo de lançamento, com os nomes que a produção já usa. */
export const KIND_LABELS = { one_off: "Compras avulsas e estornos", installment: "Parcelas", recurring: "Recorrências", refund: "Estornos" };

// tokens-ok: EX.22 o ✕ do chip é 18×18
const CLEAR_SIZE = 18;
const chip = { ...TYPE.chipLabel, display: "inline-flex", alignItems: "center", gap: SPACE[6], height: CONTROL_H.xs, padding: `0 ${SPACE[10]}px`, border: `1px solid ${T.borderHov}`, borderRadius: RADIUS.pill, background: T.surface, color: T.ink, cursor: "pointer", whiteSpace: "nowrap", boxSizing: "border-box" };
const squareBtn = { ...TYPE.button, width: CONTROL_H.xs, height: CONTROL_H.xs, padding: `0 ${SPACE[8]}px`, border: `1px solid ${T.border}`, borderRadius: RADIUS.control, background: T.surface, color: T.ink, cursor: "pointer", boxSizing: "border-box" };
const option = { ...TYPE.rowText, display: "block", width: "100%", minHeight: CONTROL_H.lg, padding: `0 ${SPACE[10]}px`, border: "none", borderRadius: RADIUS.option, textAlign: "left", cursor: "pointer", background: "transparent", color: T.ink };

/** Menu de escolha única preso a um botão (a fatura, o tipo): `role=menuitemradio`, Esc fecha e devolve o foco. */
export function RadioMenu({ anchorRef, label, options, value, onPick, onClose }) {
  const id = useId();
  return (
    <AnchoredMenu anchorRef={anchorRef} id={id} onClose={onClose} width={230} aria-label={label} style={{ borderRadius: RADIUS.panel, padding: SPACE[6] }}>
      {options.map((o) => (
        <button key={o.id} type="button" role="menuitemradio" aria-checked={o.id === value} onClick={() => onPick(o)} style={{ ...option, ...(o.id === value ? { background: T.blueLight, color: T.blue } : null) }}>{o.label}</button>
      ))}
    </AnchoredMenu>
  );
}

function NeutralChip({ label, color, onRemove }) {
  return (
    <span style={{ ...chip, cursor: "default", padding: `0 ${SPACE[6]}px 0 ${SPACE[10]}px` }}>
      {color ? <span aria-hidden="true" style={{ width: SIZE.swatch, height: SIZE.swatch, borderRadius: RADIUS.swatch, background: color }} /> : null}
      <span>{label}</span>
      <button type="button" aria-label={`Remover filtro ${label}`} onClick={onRemove} style={{ ...TYPE.chartAxis, width: CLEAR_SIZE, height: CLEAR_SIZE, borderRadius: RADIUS.pill, border: "none", background: "transparent", color: T.inkGhost, cursor: "pointer", padding: 0 }}>✕</button>
    </span>
  );
}

/**
 * EX.19–EX.25: a barra de filtros do Extrato: busca, "Filtros" (tipo), "Fatura de {mês} ▾" (escolher a fatura), os chips neutros
 * (categoria, semana, tipo), "Limpar N", "↶ Desfazer / ↷ Refazer" e "Exibição" (que vem de fora em `display`).
 * Com texto na busca o chip da fatura fica, apagado: a busca olha todas as faturas (N34).
 */
export function LedgerFilterBar({ search, onSearch, searchRef, invoiceLabel, invoices, invoiceKey, onPickInvoice, mutedInvoice, kind, onKind, chips, clearCount, onClear, canUndo, canRedo, onUndo, onRedo, display }) {
  const [open, setOpen] = useState(null);
  const kindRef = useRef(null);
  const invoiceRef = useRef(null);
  const close = () => { const anchor = open === "kind" ? kindRef : invoiceRef; setOpen(null); anchor.current?.focus(); };
  return (
    <div role="group" aria-label="Filtros do extrato" style={{ display: "flex", alignItems: "center", gap: SPACE[8], flexWrap: "wrap", minWidth: 0 }}>
      <label style={{ ...TYPE.rowMeta, flex: "0 1 280px", display: "flex", alignItems: "center", gap: SPACE[8], height: CONTROL_H.xs, padding: `0 ${SPACE[10]}px`, border: `1px solid ${T.border}`, borderRadius: RADIUS.option, background: T.surface, color: T.inkGhost, boxSizing: "border-box" }}>
        <Search size={14} aria-hidden="true" />
        <input ref={searchRef} type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Buscar por descrição…" aria-label="Buscar por descrição" style={{ ...TYPE.rowMeta, flex: 1, minWidth: 0, border: 0, outline: 0, background: "transparent", color: T.ink }} />
      </label>
      <button ref={kindRef} type="button" aria-haspopup="menu" aria-expanded={open === "kind"} onClick={() => setOpen(open === "kind" ? null : "kind")} style={chip}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 5h18l-7 8v5l-4 2v-7z" /></svg>Filtros
      </button>
      {open === "kind" ? <RadioMenu anchorRef={kindRef} label="Filtrar por tipo" value={kind ?? "all"} options={[{ id: "all", label: "Tudo" }, ...Object.entries(KIND_LABELS).map(([id, label]) => ({ id, label }))]} onPick={(o) => { onKind(o.id === "all" ? null : o.id); setOpen(null); kindRef.current?.focus(); }} onClose={close} /> : null}
      <button ref={invoiceRef} type="button" aria-haspopup="menu" aria-expanded={open === "invoice"} aria-label={`Recorte de tempo: ${invoiceLabel}. Ajustar.`} onClick={() => setOpen(open === "invoice" ? null : "invoice")} style={{ ...chip, ...(mutedInvoice ? { color: T.inkGhost, borderColor: T.border } : null) }}>
        {invoiceLabel} ▾
      </button>
      {open === "invoice" ? <RadioMenu anchorRef={invoiceRef} label="Fatura" value={invoiceKey} options={invoices.map((i) => ({ id: i.key, label: `${monthName(i.month)} ${i.year}`, invoice: i }))} onPick={(o) => { onPickInvoice(o.invoice); setOpen(null); invoiceRef.current?.focus(); }} onClose={close} /> : null}
      {chips.map((c) => <NeutralChip key={c.id} label={c.label} color={c.color} onRemove={c.onRemove} />)}
      {clearCount > 0 ? <button type="button" onClick={onClear} style={{ ...TYPE.captionStrong, marginLeft: SPACE[4], border: "none", background: "none", padding: 0, color: T.blue, textDecoration: "underline", cursor: "pointer" }}>Limpar {clearCount}</button> : null}
      <span style={{ flex: 1 }} />
      <button type="button" aria-label="Desfazer filtro" aria-disabled={!canUndo} onClick={() => canUndo && onUndo()} style={{ ...squareBtn, color: canUndo ? T.ink : T.inkFaint, cursor: canUndo ? "pointer" : "default" }}>↶</button>
      <button type="button" aria-label="Refazer filtro" aria-disabled={!canRedo} onClick={() => canRedo && onRedo()} style={{ ...squareBtn, color: canRedo ? T.ink : T.inkFaint, cursor: canRedo ? "pointer" : "default" }}>↷</button>
      {display}
    </div>
  );
}
