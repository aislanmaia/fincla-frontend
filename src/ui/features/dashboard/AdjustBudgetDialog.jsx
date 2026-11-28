import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { T } from "../../tokens";
import { G } from "../../typography";
import { setBudgetMonthLimit, updateBudget } from "../../../api/budgets";
import { parseBudgetAmountInput } from "../../data/budgetsAdapter.js";
import { currencyInfo } from "../../money/currencyRegistry.js";
import { monthName, moneyRound } from "./overviewAlertsView.js";

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Esc e Tab da janela são tratados NA JANELA (fase de captura), antes da gaveta que está por baixo:
 * assim Esc fecha só esta decisão e o Tab não escapa para a gaveta.
 */
function useDialogKeys(ref, onEscape) {
  const escRef = useRef(onEscape);
  escRef.current = onEscape;
  useEffect(() => {
    const trigger = document.activeElement;
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        escRef.current();
        return;
      }
      if (e.key !== "Tab" || !ref.current) return;
      const items = Array.from(ref.current.querySelectorAll(FOCUSABLE));
      if (items.length === 0) return;
      e.stopPropagation();
      const first = items[0];
      const last = items[items.length - 1];
      const inside = ref.current.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      if (trigger && document.contains(trigger) && typeof trigger.focus === "function") trigger.focus();
    };
  }, [ref]);
}

/**
 * "Ajustar orçamento" (#377): decisão com o limite de hoje, o gasto do mês, a média, o novo limite e
 * "vale para". No computador é janela no meio da tela; no celular, folha de baixo com teclado numérico.
 * Salvar: "só este mês" = limite do mês (PUT); "daqui em diante" = novo limite normal (PATCH).
 * Os avisos se atualizam sozinhos (as chamadas avisam a tela, que relê os avisos).
 */
export function AdjustBudgetDialog({ alert, budgetId, organizationId, asOfDate, isMobile, onClose }) {
  const b = alert.budget;
  const month = monthName(asOfDate);
  const monthKey = String(asOfDate).slice(0, 7);
  const currency = b.limit?.currency ?? null;
  const [text, setText] = useState("");
  const [scope, setScope] = useState("month");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const ref = useRef(null);
  const inputRef = useRef(null);
  useDialogKeys(ref, () => { if (!saving) onClose(); });
  useEffect(() => { inputRef.current?.focus(); }, []);

  const value = parseBudgetAmountInput(text, currency);
  const canSave = value > 0 && !saving;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      if (scope === "month") await setBudgetMonthLimit(budgetId, organizationId, monthKey, value);
      else await updateBudget(budgetId, organizationId, { amount: value }, String(asOfDate).slice(0, 10));
      onClose();
    } catch {
      setError("Não foi possível salvar. Tente de novo.");
      setSaving(false);
    }
  };

  const monthLabel = `Só ${month}`;
  const onwardLabel = isMobile ? "Daqui em diante" : `${capitalize(month)} em diante`;
  const radio = (key, label) => (
    <label key={key} style={{ ...G, display: "flex", alignItems: "center", gap: 10, minHeight: 44, fontSize: 14, color: T.ink, cursor: "pointer" }}>
      <input type="radio" name="adjust-scope" checked={scope === key} onChange={() => setScope(key)} />
      {label}
    </label>
  );
  const symbol = currency ? currencyInfo(currency).symbol : "";
  const hoje = isMobile ? `Hoje: ${moneyRound(b.limit)}` : `Hoje: ${moneyRound(b.limit)} por mês`;

  const panel = (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={`Ajustar orçamento de ${alert.category.name}`}
      style={isMobile
        ? { background: T.surface, borderRadius: "16px 16px 0 0", padding: 20, display: "flex", flexDirection: "column", gap: 14, width: "100%", boxSizing: "border-box" }
        : { background: T.surface, borderRadius: 14, padding: 24, display: "flex", flexDirection: "column", gap: 14, width: 420, maxWidth: "92vw", boxSizing: "border-box" }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <h3 style={{ ...G, margin: 0, fontSize: 18, fontWeight: 700, color: T.ink }}>Ajustar orçamento de {alert.category.name}</h3>
        {isMobile ? (
          <button type="button" aria-label="Fechar" onClick={onClose} disabled={saving} style={{ minWidth: 44, minHeight: 44, border: "none", background: "none", cursor: "pointer", color: T.inkMid }}>
            <X size={18} aria-hidden />
          </button>
        ) : null}
      </div>
      <div style={{ ...G, fontSize: 13, color: T.inkMid }}>{hoje} · gasto em {month}: {moneyRound(b.spent)}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label htmlFor="adjust-budget-amount" style={{ ...G, fontSize: 12, fontWeight: 700, color: T.inkLight }}>Novo limite mensal</label>
        <div style={{ display: "flex", alignItems: "center", gap: 8, border: `1px solid ${T.border}`, borderRadius: 10, padding: "0 12px", minHeight: 44 }}>
          <span style={{ ...G, color: T.inkMid }}>{symbol}</span>
          <input
            id="adjust-budget-amount"
            ref={inputRef}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } }}
            style={{ ...G, flex: 1, minWidth: 0, border: "none", outline: "none", fontSize: 16, background: "transparent", color: T.ink }}
          />
        </div>
        {b.average ? <span style={{ ...G, fontSize: 12, color: T.inkLight }}>Sua média: {moneyRound(b.average)}</span> : null}
      </div>
      <fieldset style={{ border: "none", margin: 0, padding: 0 }}>
        <legend style={{ ...G, fontSize: 12, fontWeight: 700, color: T.inkLight, padding: 0 }}>Vale para</legend>
        {radio("month", monthLabel)}
        {radio("onward", onwardLabel)}
      </fieldset>
      {error ? <div role="alert" style={{ ...G, fontSize: 13, color: T.red }}>{error}</div> : null}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        {isMobile ? null : (
          <button type="button" onClick={onClose} disabled={saving} style={{ ...G, minHeight: 44, borderRadius: 10, padding: "0 16px", fontSize: 14, fontWeight: 700, cursor: "pointer", border: `1px solid ${T.border}`, background: T.surface, color: T.ink }}>
            Cancelar
          </button>
        )}
        <button type="button" onClick={save} disabled={!canSave} style={{ ...G, minHeight: 44, borderRadius: 10, padding: "0 16px", fontSize: 14, fontWeight: 700, cursor: canSave ? "pointer" : "default", border: "none", background: T.ink, color: "#fff", opacity: canSave ? 1 : 0.5, flex: isMobile ? 1 : "none" }}>
          Salvar
        </button>
      </div>
    </div>
  );

  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 80, display: "flex", flexDirection: "column", justifyContent: isMobile ? "flex-end" : "center", alignItems: isMobile ? "stretch" : "center" }}>
      <div aria-hidden onClick={() => { if (!saving) onClose(); }} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.4)" }} />
      <div style={{ position: "relative", display: "flex", justifyContent: "center", width: isMobile ? "100%" : "auto" }}>{panel}</div>
    </div>,
    document.body,
  );
}

function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}
