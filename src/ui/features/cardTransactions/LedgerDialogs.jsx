import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

import { Btn, Select } from "../../components/primitives.jsx";
import { T } from "../../tokens.js";
import { G } from "../../typography.js";
import { useFocusTrap } from "../../components/useFocusTrap.js";
import { ClientAccountStrip } from "../clientView/ClientAccountStrip.jsx";
import { fmtCount } from "../../formatters.js";

/** Casca comum: dialog modal com foco preso, Escape e clique no fundo para fechar. */
export function LedgerModal({ title, onClose, children, side = false, sheet = false, width = 420, writes = false }) {
  const ref = useRef(null);
  const closeRef = useRef(null);
  useFocusTrap(ref, true);
  useEffect(() => { closeRef.current?.focus(); }, []);
  return <div ref={ref} role="dialog" aria-modal="true" aria-label={title} onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); onClose(); } }}
    style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(15,15,13,.35)", display: "flex", justifyContent: side ? "flex-end" : "center", alignItems: sheet ? "flex-end" : side ? "stretch" : "center" }} onClick={onClose}>
    <div style={{ ...G, background: T.surface, width: sheet ? "100%" : side ? Math.min(width, 380) : "min(92vw, " + width + "px)", maxHeight: sheet ? "85dvh" : side ? "100%" : "88dvh", boxSizing: "border-box", borderRadius: sheet ? "18px 18px 0 0" : side ? 0 : 14, padding: sheet ? "20px 20px calc(20px + env(safe-area-inset-bottom, 0px))" : 20, overflowY: "auto", display: "flex", flexDirection: "column", gap: 14 }} onClick={(event) => event.stopPropagation()}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <h2 style={{ ...G, margin: 0, fontSize: 16 }}>{title}</h2>
        <button ref={closeRef} type="button" aria-label="Fechar" onClick={onClose} style={{ border: 0, background: "none", cursor: "pointer" }}><X size={18} /></button>
      </div>
      {writes ? <ClientAccountStrip isMobile={sheet} style={{ width: "auto", margin: "0 -20px", flexShrink: 0 }} /> : null}
      {children}
    </div>
  </div>;
}

export function Outcome({ error, notice }) {
  return <>
    {error && <p role="alert" style={{ ...G, margin: 0, fontSize: 12, color: T.red }}>{error}</p>}
    {notice && <p role="status" style={{ ...G, margin: 0, fontSize: 12, color: T.inkMid }}>{notice}</p>}
  </>;
}

export function CategorizeDialog({ rows: selection, categories, onSubmit, onClose }) {
  // Estorno tem catálogo de categorias próprio: a categoria de despesa não vale para ele.
  const rows = selection.filter((row) => row.type !== "refund");
  const ignored = selection.length - rows.length;
  const [categoryId, setCategoryId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const submit = async () => {
    setBusy(true); setError(null);
    const failed = await onSubmit(categoryId);
    setBusy(false);
    if (failed) setError(failed);
  };
  return <LedgerModal writes title="Categorizar lançamentos" onClose={onClose}>
    <p style={{ ...G, margin: 0, fontSize: 12, color: T.inkMid }}>{fmtCount(rows.length)} lançamento{rows.length === 1 ? "" : "s"} selecionado{rows.length === 1 ? "" : "s"}. As etiquetas de cada um são mantidas.{ignored > 0 ? ` ${fmtCount(ignored)} estorno${ignored === 1 ? " fica" : "s ficam"} de fora: estorno mantém a categoria de estorno.` : ""}</p>
    <label style={{ ...G, display: "flex", flexDirection: "column", gap: 6, fontSize: 11, fontWeight: 700, color: T.inkMid }}>Nova categoria
      <Select aria-label="Nova categoria" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
        <option value="">Escolha…</option>
        {categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
      </Select>
    </label>
    <Outcome error={error} />
    <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}><Btn variant="outGray" onClick={onClose}>Cancelar</Btn><Btn variant="blue" disabled={!categoryId || busy || rows.length === 0} onClick={submit}>{busy ? "Aplicando…" : "Aplicar categoria"}</Btn></div>
  </LedgerModal>;
}
