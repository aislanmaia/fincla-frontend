import React, { useId } from "react";

import { Badge, ProgBar } from "./primitives.jsx";
import { BAR_H, RADIUS, SIZE, SPACE, T, TOUCH_TARGET, colorTone } from "../tokens";
import { MONEY_SIZES, TYPE } from "../typography";

// Foco (anel 2px T.blue) só por teclado e pressionado .82, por estilo imperativo (convenção da SPEC §2).
const focusVisible = (el) => {
  try { return el.matches(":focus-visible"); } catch { return true; }
};

/**
 * Grupo de linhas de lista do celular (CC.11, EC.13 "Por categoria", folhas): caixa `T.surface` com borda 1 `T.border`,
 * `RADIUS.card` e `overflow: hidden`; cabeçalho (pad 12 14 6) com o título (`TYPE.cardTitleMobile` `T.ink`) e o `aside`
 * à direita; as linhas (`ListRow`) logo abaixo, na ordem recebida, com divisória superior em todas menos a 1ª.
 * É uma região nomeada pelo título.
 */
export function RowGroup({ title, aside = null, children }) {
  const id = useId();
  let index = 0;
  const rows = React.Children.map(children, (child) => {
    if (!React.isValidElement(child)) return child;
    const first = index === 0;
    index += 1;
    return child.type === ListRow ? React.cloneElement(child, { first }) : child;
  });
  return (
    <section aria-labelledby={id} style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[8], padding: `${SPACE[12]}px ${SPACE[14]}px ${SPACE[6]}px` }}>
        <h3 id={id} style={{ ...TYPE.cardTitleMobile, margin: 0, color: T.ink }}>
          {title}
        </h3>
        {aside}
      </div>
      <div>{rows}</div>
    </section>
  );
}

/**
 * Linha de lista (CC.13, FC.07): pad 6 14, gap 10, mínimo 44, nome `TYPE.rowName` + meta `TYPE.rowMeta` `T.inkLight` à
 * esquerda e valor à direita. `value` string = valor simples `TYPE.rowText` `T.inkLight`; com `valueKind="money"` é o
 * dinheiro principal da linha (`MONEY_SIZES.row`, `T.ink`); elemento = já estilizado. `value` ausente (`undefined`) não
 * abre coluna; `null` mostra "—" (ausência nunca vira zero). Divisória superior `T.grayLight` (o `RowGroup` tira a da
 * 1ª via `first`). Com `onPress` a linha inteira é um botão: hover `T.surfaceHov`, pressionado .82 e foco por teclado
 * (outline 2px `T.blue`, offset -2). Se `name` não é texto, passe `ariaLabel` (o nome acessível do botão).
 * `swatchColor` põe o quadradinho da cor; `selected` (EC.14) pinta o fundo no tom `tint` dessa cor, põe o valor em `T.ink` e marca `aria-pressed`.
 * `chevron` põe "›" 18 em `T.inkFaint`. `progress` (0–1) desenha a barra fina k/n sem animação (CC.54).
 */
export function ListRow({ name, meta = null, value, valueKind = "plain", badge = null, onPress = null, chevron = false, progress = null, swatchColor, selected, ariaLabel, first = true }) {
  const [hover, setHover] = React.useState(false);
  const Root = onPress ? "button" : "div";
  const hasProgress = typeof progress === "number" && Number.isFinite(progress);
  const pct = hasProgress ? Math.min(100, Math.max(0, progress * 100)) : 0;
  const isSelected = selected === true;
  const background = isSelected ? colorTone(swatchColor ?? T.categoryNeutral, "tint") : onPress && hover ? T.surfaceHov : "transparent";
  const pressed = (el, on) => { el.style.opacity = on ? "0.82" : "1"; };
  return (
    <Root
      data-row
      aria-label={ariaLabel}
      aria-pressed={onPress && selected !== undefined ? isSelected : undefined}
      {...(onPress
        ? {
            type: "button",
            onClick: onPress,
            onMouseEnter: () => setHover(true),
            onMouseLeave: () => setHover(false),
            onPointerDown: (e) => pressed(e.currentTarget, true),
            onPointerUp: (e) => pressed(e.currentTarget, false),
            onPointerCancel: (e) => pressed(e.currentTarget, false),
            onPointerLeave: (e) => pressed(e.currentTarget, false),
            onFocus: (e) => { if (focusVisible(e.currentTarget)) { e.currentTarget.style.outline = `2px solid ${T.blue}`; e.currentTarget.style.outlineOffset = "-2px"; } },
            onBlur: (e) => { e.currentTarget.style.outline = ""; e.currentTarget.style.outlineOffset = ""; },
          }
        : null)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: SPACE[10],
        width: "100%",
        minHeight: TOUCH_TARGET,
        boxSizing: "border-box",
        padding: `${SPACE[6]}px ${SPACE[14]}px`,
        border: "none",
        ...(first ? null : { borderTop: `1px solid ${T.grayLight}` }),
        background,
        textAlign: "left",
        color: T.ink,
        cursor: onPress ? "pointer" : "default",
      }}
    >
      {swatchColor !== undefined ? (
        <span data-swatch aria-hidden="true" style={{ flex: "none", width: SIZE.swatchMd, height: SIZE.swatchMd, borderRadius: RADIUS.swatch, background: swatchColor ?? T.categoryNeutral }} />
      ) : null}
      <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <span style={{ display: "flex", alignItems: "center", gap: SPACE[6], minWidth: 0 }}>
          <span style={{ ...TYPE.rowName, color: T.ink, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
          {badge ? <Badge>{badge}</Badge> : null}
        </span>
        {meta ? <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{meta}</span> : null}
        {hasProgress ? (
          <span role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label={`${typeof name === "string" ? name : (ariaLabel ?? "")}: ${Math.round(pct)}%`} style={{ display: "block", marginTop: SPACE[4] }}>
            <ProgBar pct={pct} color={T.purple} h={BAR_H.thin} animate={false} />
          </span>
        ) : null}
      </span>
      {value === undefined ? null : typeof value === "string" || value === null ? (
        <span style={{ ...(valueKind === "money" ? MONEY_SIZES.row : TYPE.rowText), color: valueKind === "money" || isSelected ? T.ink : T.inkLight, whiteSpace: "nowrap" }}>{value ?? "—"}</span>
      ) : (
        <span style={{ whiteSpace: "nowrap" }}>{value}</span>
      )}
      {chevron ? (
        <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1, color: T.inkFaint }}> {/* tokens-ok: › de 18 (CC.13, board .chev) */}
          ›
        </span>
      ) : null}
    </Root>
  );
}
