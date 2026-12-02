import React from "react";

import { T } from "../../tokens";
import { G } from "../../typography";
import { useClientView } from "./clientViewContext.js";

/**
 * R11: where a consultant saves something inside a client's panel, this strip says whose account it changes.
 *
 * - `kind="entry"` (transaction forms): `Lançando na conta de {nome}` + the client's avatar.
 * - `kind="change"` (every other window, D5): `Alterando a conta de {nome}`.
 *
 * Outside the client view it renders nothing (not even an empty node), so nobody else sees a pixel of it.
 * Place it right under the window's header, OUTSIDE the scrolling region when there is one; it is also
 * `position: sticky`, which keeps it in view when a window scrolls it along with the content.
 */
export const STRIP_TEXT = { entry: "Lançando na conta de", change: "Alterando a conta de" };
const MOBILE_BELOW = 768;

const initialsOf = (name) => {
  const words = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  const picked = words.length === 1 ? [words[0]] : [words[0], words[words.length - 1]];
  return picked.map((w) => Array.from(w)[0].toUpperCase()).join("");
};

export function ClientAccountStrip({ kind = "change", isMobile, style }) {
  const { isClientView, clientName } = useClientView();
  if (!isClientView) return null;
  // Without a name the sentence still reads (same word as the top band).
  const name = String(clientName ?? "").trim() || "cliente";
  const mobile = isMobile ?? (typeof window !== "undefined" && window.innerWidth < MOBILE_BELOW);
  return (
    <div
      data-testid="client-account-strip"
      data-kind={kind}
      role="note"
      style={{
        ...G,
        position: "sticky",
        top: 0,
        zIndex: 2,
        flexShrink: 0,
        boxSizing: "border-box",
        width: "100%",
        height: mobile ? 38 : 36,
        padding: "0 20px",
        display: "flex",
        alignItems: "center",
        gap: 8,
        background: T.purpleLight,
        borderBottom: `1px solid ${T.purpleBorder}`,
        color: T.purpleDark,
        fontSize: 13,
        minWidth: 0,
        ...style,
      }}
    >
      {kind === "entry" && (
        <span
          aria-hidden="true"
          style={{
            width: 20, height: 20, borderRadius: 10, flexShrink: 0,
            background: `linear-gradient(135deg,${T.green},${T.blue})`, color: T.surface,
            fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center",
          }}
        >
          {initialsOf(name)}
        </span>
      )}
      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {STRIP_TEXT[kind] ?? STRIP_TEXT.change} <strong style={{ fontWeight: 700 }}>{name}</strong>
      </span>
    </div>
  );
}
