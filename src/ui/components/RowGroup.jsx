import React, { useId } from "react";

import { Badge, ProgBar } from "./primitives.jsx";
import { BAR_H, SPACE, T, TOUCH_TARGET } from "../tokens";
import { TYPE } from "../typography";

/**
 * Grupo de linhas de lista do celular (EC.13 "Por categoria", folhas): região nomeada pelo título (`TYPE.cardTitleMobile`
 * `T.ink`), com `aside` à direita do cabeçalho e as linhas (`ListRow`) logo abaixo, na ordem recebida.
 */
export function RowGroup({ title, aside = null, children }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[8], marginBottom: SPACE[4] }}>
        <h3 id={id} style={{ ...TYPE.cardTitleMobile, margin: 0, color: T.ink }}>
          {title}
        </h3>
        {aside}
      </div>
      <div>{children}</div>
    </section>
  );
}

/**
 * Linha de lista (hierarquia do celular, §2 Convenções): nome `TYPE.rowName` + meta `TYPE.rowMeta` `T.inkLight` à
 * esquerda e valor simples `TYPE.rowText` `T.inkLight` à direita (valor que é veredito ou dinheiro principal: passe um
 * elemento já estilizado). Mínimo 44 de altura; com `onPress` a linha inteira é um botão. `value` ausente (`undefined`)
 * não abre coluna; `null` mostra "—" (ausência nunca vira zero). `chevron` põe "›" em `T.inkFaint`. `progress` (0–1)
 * desenha a barra fina k/n sem animação (CC.54).
 */
export function ListRow({ name, meta = null, value, badge = null, onPress = null, chevron = false, progress = null }) {
  const Root = onPress ? "button" : "div";
  const hasProgress = typeof progress === "number" && Number.isFinite(progress);
  const pct = hasProgress ? Math.min(100, Math.max(0, progress * 100)) : 0;
  return (
    <Root
      data-row
      {...(onPress ? { type: "button", onClick: onPress } : null)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: SPACE[8],
        width: "100%",
        minHeight: TOUCH_TARGET,
        boxSizing: "border-box",
        padding: `${SPACE[6]}px 0`,
        border: "none",
        background: "transparent",
        textAlign: "left",
        color: T.ink,
        cursor: onPress ? "pointer" : "default",
      }}
    >
      <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <span style={{ display: "flex", alignItems: "center", gap: SPACE[6], minWidth: 0 }}>
          <span style={{ ...TYPE.rowName, color: T.ink, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
          {badge ? <Badge>{badge}</Badge> : null}
        </span>
        {meta ? <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{meta}</span> : null}
        {hasProgress ? (
          <span role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label={`${name}: ${Math.round(pct)}%`} style={{ display: "block", marginTop: SPACE[4] }}>
            <ProgBar pct={pct} color={T.purple} h={BAR_H.thin} animate={false} />
          </span>
        ) : null}
      </span>
      {value === undefined ? null : typeof value === "string" || value === null ? (
        <span style={{ ...TYPE.rowText, color: T.inkLight, whiteSpace: "nowrap" }}>{value ?? "—"}</span>
      ) : (
        <span style={{ whiteSpace: "nowrap" }}>{value}</span>
      )}
      {chevron ? (
        <span aria-hidden="true" style={{ ...TYPE.sheetTitle, color: T.inkFaint }}>
          ›
        </span>
      ) : null}
    </Root>
  );
}
