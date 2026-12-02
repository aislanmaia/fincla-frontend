import React from "react";

import { formatMoney } from "../money/formatMoney.js";
import { BAR_H, RADIUS, SIZE, SPACE, T } from "../tokens";
import { TYPE } from "../typography";

const MISSING = "—";
const num = (v) => (v === null || v === undefined || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

/** Agrupa por moeda na ordem em que aparecem; uma barra por moeda (T115): nunca se soma entre moedas. */
function groupByCurrency(parts, fallback) {
  const groups = [];
  for (const part of parts) {
    const currency = part.currency ?? fallback ?? null;
    let group = groups.find((g) => g.currency === currency);
    if (!group) groups.push((group = { currency, parts: [] }));
    group.parts.push(part);
  }
  return groups;
}

function valueText(part, currency) {
  const amount = num(part.amount);
  if (amount === null || !currency) return MISSING;
  return formatMoney(amount, currency) ?? MISSING;
}

/**
 * Barra dividida + legenda (tela inicial TI.09/TI.10, Compromissos CC.08–CC.10/CP.07). `parts[{key,label,amount,color}]`
 * (opcional por parte: `currency`, `note`, `noteTone="danger"`). A parte zero (ou negativa) some da barra e da legenda;
 * valor ausente (`null`) não desenha trecho e aparece como "—" na legenda. Largura do trecho = valor / total da MESMA moeda;
 * com duas moedas saem duas barras, cada uma com a sua legenda. Sem moeda conhecida o valor é "—" (nunca BRL suposto).
 * Legenda: quadradinho na cor · nome · valor. Com `onPartPress(key)` o trecho e o item da legenda viram botões.
 */
export function SegmentedBar({ parts, currency = null, height = BAR_H.split, onPartPress = null }) {
  const visible = parts.filter((p) => {
    const a = num(p.amount);
    return a === null || a > 0;
  });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[12] }}>
      {groupByCurrency(visible, currency).map((group) => {
        const drawn = group.parts.filter((p) => num(p.amount) !== null);
        return (
          <div key={group.currency ?? "none"} style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}>
            {drawn.length ? (
              <div data-bar data-bar-currency={group.currency ?? ""} style={{ display: "flex", gap: 2, height, borderRadius: RADIUS.pill, overflow: "hidden" }}> {/* tokens-ok: vão de 2 entre trechos (TI.09) */}
                {drawn.map((part) => {
                  const Seg = onPartPress ? "button" : "div";
                  return (
                    <Seg
                      key={part.key}
                      data-segment={part.key}
                      {...(onPartPress ? { type: "button", onClick: () => onPartPress(part.key), "aria-label": `Trecho ${part.label}, ${valueText(part, group.currency)}` } : null)}
                      style={{ flexGrow: num(part.amount), flexShrink: 1, flexBasis: 0, minWidth: 0, padding: 0, border: "none", background: part.color ?? T.categoryNeutral, cursor: onPartPress ? "pointer" : "default" }}
                    />
                  );
                })}
              </div>
            ) : null}
            <ul role="list" style={{ display: "flex", flexWrap: "wrap", gap: `${SPACE[8]}px ${SPACE[20]}px`, margin: 0, padding: 0, listStyle: "none" }}>
              {group.parts.map((part) => {
                const Item = onPartPress ? "button" : "span";
                return (
                  <li key={part.key} style={{ display: "block" }}>
                    <Item
                      {...(onPartPress ? { type: "button", onClick: () => onPartPress(part.key) } : null)}
                      style={{ display: "inline-flex", alignItems: "center", gap: SPACE[6], padding: 0, border: "none", background: "transparent", color: T.ink, cursor: onPartPress ? "pointer" : "default", textAlign: "left" }}
                    >
                      <span data-swatch aria-hidden="true" style={{ flex: "none", width: SIZE.swatchMd, height: SIZE.swatchMd, borderRadius: RADIUS.swatch, background: part.color ?? T.categoryNeutral }} />
                      <span style={{ ...TYPE.support, color: T.ink }}>{part.label}</span>
                      {" "}
                      <span style={{ ...TYPE.chipValue, color: T.ink }}>{valueText(part, group.currency)}</span>
                      {part.note ? (
                        <>
                          {" "}
                          <span style={{ ...TYPE.rowMeta, color: part.noteTone === "danger" ? T.redDeep : T.inkLight }}>{part.note}</span>
                        </>
                      ) : null}
                    </Item>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
