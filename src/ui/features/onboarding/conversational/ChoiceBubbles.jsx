import React, { useEffect, useRef, useState } from "react";
import { T } from "../../../tokens";
import { G } from "../../../typography";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion.js";

const COLLAPSE_MS = 240;

/**
 * `inline`: os balões fluem em linha (quebram de linha), em vez de um por linha (usado nas categorias).
 *
 * Opções como balões do usuário (alinhadas à direita; raio 16, canto inferior direito 4).
 *
 * - Escolha única: `value` = valor escolhido (ou null). Ao escolher, SÓ a escolhida permanece
 *   (as outras colapsam suave e saem do DOM).
 * - Múltipla escolha (`multiple`): `value` = array; cada toque liga/desliga (`aria-pressed`) e o botão
 *   de confirmação (`confirmLabel`) chama `onConfirm`. Com `confirmed`, só as marcadas permanecem.
 *
 * `options`: [{ value, label }]. O desligamento por tempo (não por `transitionend`) garante que o
 * colapso nunca fica preso se o evento não disparar.
 */
export function ChoiceBubbles({
  options,
  value = null,
  onChange,
  multiple = false,
  confirmed = false,
  confirmLabel = "Confirmar",
  confirmDisabled = false,
  hideConfirm = false,
  onConfirm,
  isMobile = false,
  inline = false,
  label,
}) {
  const reduced = usePrefersReducedMotion();
  const selected = multiple ? (Array.isArray(value) ? value : []) : value == null ? [] : [value];
  const settled = multiple ? confirmed : value != null;
  const [pruned, setPruned] = useState(settled && reduced);
  const timer = useRef(null);

  useEffect(() => {
    if (!settled) {
      setPruned(false);
      return undefined;
    }
    if (reduced) {
      setPruned(true);
      return undefined;
    }
    timer.current = setTimeout(() => setPruned(true), COLLAPSE_MS);
    return () => clearTimeout(timer.current);
  }, [settled, reduced]);

  const minH = isMobile ? 44 : 40;
  const visible = pruned ? options.filter((o) => selected.includes(o.value)) : options;

  const choose = (opt) => {
    if (settled) return;
    if (multiple) {
      onChange?.(selected.includes(opt.value) ? selected.filter((v) => v !== opt.value) : [...selected, opt.value]);
    } else {
      onChange?.(opt.value);
    }
  };

  return (
    <div role="group" aria-label={label} style={inline ? { display: "flex", flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 } : { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
      <style>{".fincla-ob-opt{transition:background-color 160ms ease}.fincla-ob-opt:hover:not(:disabled){background:#EFF4FF !important}"}</style>
      {visible.map((opt) => {
        const isSel = selected.includes(opt.value);
        const collapsing = settled && !pruned && !isSel;
        return (
          <div
            key={String(opt.value)}
            aria-hidden={collapsing ? "true" : undefined}
            style={{
              display: "flex",
              justifyContent: "flex-end",
              maxWidth: "100%",
              overflow: "hidden",
              maxHeight: collapsing ? 0 : 120,
              opacity: collapsing ? 0 : 1,
              marginBottom: collapsing && !inline ? -8 : 0,
              transition: reduced ? "none" : `max-height ${COLLAPSE_MS}ms ease, opacity ${COLLAPSE_MS}ms ease, margin ${COLLAPSE_MS}ms ease`,
            }}
          >
            <button
              type="button"
              className={isSel ? undefined : "fincla-ob-opt"}
              aria-pressed={isSel}
              disabled={settled}
              tabIndex={collapsing ? -1 : undefined}
              onClick={() => choose(opt)}
              style={{
                ...G,
                minHeight: `var(--ob-h-opt, ${minH}px)`,
                padding: "8px var(--ob-padx-opt, 14px)",
                borderRadius: "16px 16px 4px 16px",
                border: `1.5px solid ${T.blue}`,
                background: isSel ? T.blue : T.surface,
                color: isSel ? "#fff" : "#1D4ED8",
                fontSize: "var(--ob-fs-opt, 14px)",
                fontWeight: isSel ? 600 : 500,
                textAlign: "right",
                cursor: settled ? "default" : "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              {opt.label}
              {opt.badge ? (
                <span style={{ fontSize: "var(--ob-fs-badge, 11px)", fontWeight: 600, borderRadius: 99, padding: "1px 7px", background: isSel ? "rgba(255,255,255,.22)" : "#EFF4FF", color: isSel ? "#fff" : "#1D4ED8" }}>{opt.badge}</span>
              ) : null}
              {isSel ? <span aria-hidden="true">✓</span> : null}
            </button>
          </div>
        );
      })}
      {multiple && !confirmed && !hideConfirm ? (
        <button
          type="button"
          disabled={confirmDisabled}
          onClick={() => onConfirm?.()}
          style={{
            ...G,
            minHeight: isMobile ? 48 : 44,
            padding: "0 18px",
            borderRadius: 12,
            border: "none",
            background: confirmDisabled ? T.inkFaint : T.ink,
            color: "#fff",
            fontSize: 14,
            fontWeight: 600,
            cursor: confirmDisabled ? "not-allowed" : "pointer",
          }}
        >
          {confirmLabel}
        </button>
      ) : null}
    </div>
  );
}
