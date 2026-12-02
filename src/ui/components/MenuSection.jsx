import React, { useId } from "react";

import { Badge } from "./primitives.jsx";
import { RADIUS, SPACE, T, TOUCH_TARGET } from "../tokens";
import { TYPE } from "../typography";

/**
 * Seção de um menu "⋯" (FC.15, CC.61, JN.20): cabeçalho `TYPE.tableHead` em `T.inkGhost` (28 de altura, pad 10 14 4) e
 * os itens logo abaixo. Vive dentro de um `AnchoredMenu` (`role="menu"`); a seção é um grupo com o título como nome.
 */
export function MenuSection({ title, children }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <div
        id={id}
        style={{ ...TYPE.tableHead, color: T.inkGhost, minHeight: 28, boxSizing: "border-box", padding: `${SPACE[10]}px ${SPACE[14]}px ${SPACE[4]}px` }} // tokens-ok: altura do cabeçalho da seção é 28 na SPEC (FC.15)
      >
        {title}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: SPACE[2] }}>{children}</div>
    </div>
  );
}

/**
 * Item de menu: botão `role="menuitem"` com no mínimo 44 de altura, pad 0 14, `RADIUS.option`. `tone="danger"` usa
 * `T.redDeep` (Arquivar). `badge` (texto ou número) aparece à direita num `Badge`. `mobile` troca o texto para
 * `TYPE.rowTextSheet` 15/400 (folha do celular); o computador usa `TYPE.rowText` 14/400.
 */
export function MenuItem({ label, badge = null, onSelect, tone = "default", mobile = false, disabled = false }) {
  const [hover, setHover] = React.useState(false);
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onSelect}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        ...(mobile ? TYPE.rowTextSheet : TYPE.rowText),
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: SPACE[8],
        width: "100%",
        minHeight: TOUCH_TARGET,
        boxSizing: "border-box",
        padding: `0 ${SPACE[14]}px`,
        border: "none",
        borderRadius: RADIUS.option,
        background: hover && !disabled ? T.surfaceHov : "transparent",
        color: tone === "danger" ? T.redDeep : T.ink,
        textAlign: "left",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.48 : 1,
      }}
    >
      <span style={{ minWidth: 0 }}>{label}</span>
      {badge !== null && badge !== undefined && badge !== "" ? <Badge>{badge}</Badge> : null}
    </button>
  );
}
