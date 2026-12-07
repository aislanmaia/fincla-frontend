import { useEffect, useRef, useState } from "react";

import { CONTROL_H, RADIUS, SPACE, T } from "../../tokens.js";
import { G, TYPE } from "../../typography.js";

export const MONO = { fontFamily: "'Geist Mono', ui-monospace, monospace" };

/** Copia para a área de transferência; cai no `execCommand` onde a API moderna não existe (HTTP, WebView antigo). */
export async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* cai no plano B */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function CopyButton({ text, label = "Copiar", copiedLabel = "Copiado", ariaLabel, isMobile = false }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onClick = async () => {
    const ok = await copyText(text);
    if (!ok) return;
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button type="button" onClick={onClick} aria-label={ariaLabel}
      style={{ ...TYPE.buttonSm, height: isMobile ? CONTROL_H.lg : CONTROL_H.xs, padding: `0 ${SPACE[12]}px`, borderRadius: RADIUS.option, border: "none", background: copied ? T.greenLight : T.grayLight, color: copied ? T.greenDeep : T.inkMid, cursor: "pointer", flexShrink: 0 }}>
      {copied ? copiedLabel : label}
    </button>
  );
}

/** Endereço (ou comando) em mono + botão de copiar. */
export function CopyRow({ value, ariaLabel, isMobile = false, wrap = false, label, copiedLabel }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: SPACE[8], border: `1px solid ${T.border}`, borderRadius: RADIUS.control, background: T.surface, padding: `${SPACE[4]}px ${SPACE[4]}px ${SPACE[4]}px ${SPACE[12]}px`, minHeight: isMobile ? CONTROL_H.xl : CONTROL_H.md, minWidth: 0 }}>
      <code style={{ ...TYPE.support, ...MONO, color: T.ink, flex: 1, minWidth: 0, ...(wrap ? { whiteSpace: "pre-wrap", wordBreak: "break-all" } : { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }) }}>{value}</code>
      <CopyButton text={value} ariaLabel={ariaLabel} isMobile={isMobile} {...(label ? { label } : null)} {...(copiedLabel ? { copiedLabel } : null)} />
    </div>
  );
}

/** Passo a passo numerado; `first` destaca o número 1 em tinta (o passo de ação). */
export function Steps({ items, label }) {
  return (
    <ol aria-label={label} style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: SPACE[12] }}>
      {items.map((content, i) => (
        <li key={i} style={{ display: "flex", gap: SPACE[12], alignItems: "flex-start" }}>
          <span aria-hidden="true" style={{ ...TYPE.stateTag, flexShrink: 0, width: 26, height: 26, borderRadius: RADIUS.pill, display: "flex", alignItems: "center", justifyContent: "center", background: i === 0 ? T.ink : T.grayLight, color: i === 0 ? T.surface : T.inkMid }}>{i + 1}</span>{/* tokens-ok: 26x26 = bolinha do passo, da prancha */}
          <div style={{ ...TYPE.rowText, color: T.ink, minWidth: 0, flex: 1 }}>{content}</div>
        </li>
      ))}
    </ol>
  );
}

export const strong = (text) => <strong>{text}</strong>;

export const primaryLinkStyle = (isMobile) => ({
  ...(isMobile ? TYPE.buttonMobile : TYPE.button), ...G, height: isMobile ? CONTROL_H.cta : CONTROL_H.md, padding: `0 ${SPACE[16]}px`, display: "inline-flex", alignItems: "center", justifyContent: "center",
  borderRadius: RADIUS.controlSm, background: T.ink, color: T.surface, textDecoration: "none",
});
