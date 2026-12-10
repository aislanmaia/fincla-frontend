import React, { useId } from "react";

import { Badge } from "./primitives.jsx";
import { RADIUS, SPACE, T, TOUCH_TARGET } from "../tokens";
import { TYPE } from "../typography";

// Foco (anel 2px T.blue) só por teclado e pressionado .82, desenhados no VISUAL por estilo imperativo (convenção da SPEC §2).
const focusVisible = (el) => {
  try { return el.matches(":focus-visible"); } catch { return true; }
};
const ringOn = (el, offset = "2px") => { if (el) { el.style.outline = `2px solid ${T.blue}`; el.style.outlineOffset = offset; } };
const ringOff = (el) => { if (el) { el.style.outline = ""; el.style.outlineOffset = ""; } };
const press = (el, on) => { if (el) el.style.opacity = on ? "0.82" : "1"; };

/**
 * Seção de um menu "⋯" (FC.15, CC.61, JN.20): cabeçalho `TYPE.tableHead` em `T.inkGhost` (28 de altura, pad 10 14 4) e
 * os itens logo abaixo. Vive dentro de um `AnchoredMenu` (`role="menu"`); a seção é um grupo com o título como nome.
 */
export function MenuSection({ title, children, mobile = false }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <div
        id={id}
        style={{ ...TYPE.tableHead, lineHeight: "14px", color: T.inkGhost, minHeight: 28, boxSizing: "border-box", padding: `${SPACE[10]}px ${SPACE[14]}px ${SPACE[4]}px` }} // tokens-ok: cabeçalho de 28 = pad 10+4 + linha de 14 (FC.15, JN.20)
      >
        {title}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: mobile ? 0 : SPACE[2] }}>{children}</div>
    </div>
  );
}

/**
 * Item de menu: botão `role="menuitem"` com no mínimo 44 de altura, pad 0 14, `RADIUS.option`. `tone="danger"` usa
 * `T.redDeep` (Arquivar). Mobile = FC.15: 44 + 1 de borda superior (45 no total), borda `T.grayLight`, sem raio e sem gap (use `MenuSection mobile`). `badge` (texto ou número) aparece à direita num `Badge`. `mobile` troca o texto para
 * `TYPE.rowTextSheet` 15/400 (folha do celular); o computador usa `TYPE.rowText` 14/400.
 */
export function MenuItem({ label, badge = null, onSelect, tone = "default", mobile = false, disabled = false }) {
  const [hover, setHover] = React.useState(false);
  const pressRef = React.useRef(null);
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onSelect}
      onPointerDown={() => { if (!disabled) pressRef.current && press(pressRef.current, true); }}
      onPointerUp={() => press(pressRef.current, false)}
      onPointerCancel={() => press(pressRef.current, false)}
      onPointerLeave={() => press(pressRef.current, false)}
      onFocus={(e) => { if (focusVisible(e.currentTarget)) ringOn(e.currentTarget, "-2px"); }}
      onBlur={(e) => ringOff(e.currentTarget)}
      ref={pressRef}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        ...(mobile ? TYPE.rowTextSheet : TYPE.rowText),
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: SPACE[8],
        width: "100%",
        minHeight: mobile ? TOUCH_TARGET + 1 : TOUCH_TARGET, // mobile (FC.15): 44 de conteúdo + 1 de borda superior
        boxSizing: "border-box",
        padding: `0 ${SPACE[14]}px`,
        border: "none",
        ...(mobile ? { borderTop: `1px solid ${T.grayLight}` } : null),
        borderRadius: mobile ? 0 : RADIUS.option,
        background: hover && !disabled ? T.surfaceHov : "transparent",
        color: tone === "danger" ? T.redDeep : T.ink,
        textAlign: "left",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.48 : 1,
      }}
    >
      <span style={{ flex: 1, minWidth: 0 }}>{label}</span>
      {badge !== null && badge !== undefined && badge !== "" ? <Badge>{badge}</Badge> : null}
    </button>
  );
}
