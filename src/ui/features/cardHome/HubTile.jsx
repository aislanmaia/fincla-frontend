import React from "react";

import { Btn } from "../../components/primitives.jsx";
import { SkelText } from "../../components/Skeleton.jsx";
import { RADIUS, SPACE, T, TOUCH_TARGET } from "../../tokens";
import { TYPE } from "../../typography";

/** Caixa branca de um bloco da tela inicial (TI.04, TI.15, TI.39, TI.58, TI.67): borda 1 `T.border`, `RADIUS.card`, pad 20. */
export function Panel({ children, style, as: Tag = "section", ...rest }) {
  return (
    <Tag
      {...rest}
      style={{ display: "flex", flexDirection: "column", boxSizing: "border-box", padding: SPACE[20], background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, minWidth: 0, ...style }}
    >
      {children}
    </Tag>
  );
}

/** Erro de bloco (§5): a frase da SPEC com ponto final e "Tentar de novo", que refaz só o pedido daquele bloco. */
export function SectionError({ message, onRetry, compact = false }) {
  return (
    <div role="alert" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: SPACE[8] }}>
      <span style={{ ...TYPE.rowText, color: T.inkMid }}>{message}</span>
      {onRetry ? <Btn variant="secondary" size={compact ? "sm" : "lg"} onClick={onRetry}>Tentar de novo</Btn> : null}
    </div>
  );
}

/**
 * Tile de dois dados do topo (TI.13 "Próximo vencimento", TI.14 "Comprometido em parcelas"): rótulo `TYPE.rowMeta`, valor
 * `TYPE.cardTitle` 16/600, linha 3 `TYPE.rowMeta`. `onPress` o faz botão. `state`: `loading` (esqueleto, mesma altura),
 * `error` ("—" + "Tentar de novo" no tile), `empty` (`emptyText`), `ready`.
 */
export function HubTile({ label, value, sub = null, onPress = null, state = "ready", emptyText = null, errorMessage = null, onRetry = null, compact = false }) {
  const [hover, setHover] = React.useState(false);
  const Root = onPress ? "button" : "div";
  const body = state === "loading" ? (
    <>
      <SkelText sample="Próximo vencimento" style={{ ...TYPE.rowMeta }} />
      <SkelText sample="02/12 · Travel" style={{ ...TYPE.cardTitle }} />
      <SkelText sample="R$ 1.165,18" style={{ ...TYPE.rowMeta }} />
    </>
  ) : state === "error" ? (
    <>
      <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{label}</span>
      <span style={{ ...TYPE.cardTitle, color: T.ink }}>—</span>
      <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{errorMessage}</span>
    </>
  ) : (
    <>
      <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{label}</span>
      <span style={{ ...(compact ? TYPE.cardTitleMobile : TYPE.cardTitle), color: T.ink }}>{state === "empty" ? emptyText : value}</span>
      {state === "empty" || !sub ? null : <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{sub}</span>}
    </>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[8], minWidth: 0 }}>
      <Root
        {...(onPress && state === "ready" ? { type: "button", onClick: onPress } : null)}
        data-tile={label}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{
          display: "flex", flexDirection: "column", gap: SPACE[4], flex: 1, boxSizing: "border-box", padding: `${SPACE[14]}px ${SPACE[16]}px`, textAlign: "left",
          background: T.surface, border: `1px solid ${hover && onPress && state === "ready" ? T.borderHov : T.border}`, borderRadius: RADIUS.card, font: "inherit", color: T.ink,
          cursor: onPress && state === "ready" ? "pointer" : "default", minWidth: 0, minHeight: compact ? TOUCH_TARGET : undefined,
        }}
      >
        {body}
      </Root>
      {state === "error" && onRetry ? <Btn variant="secondary" size="sm" onClick={onRetry}>Tentar de novo</Btn> : null}
    </div>
  );
}
