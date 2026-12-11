import React from "react";
import { T } from "../../../tokens";
import { G } from "../../../typography";

/**
 * Passo de Open Finance. Construído e desligado: o Fincla não tem a integração.
 * Nunca é renderizado enquanto `OPEN_FINANCE_ENABLED` (flowModel.js) for false.
 */
export function OpenFinanceStep({ onConnect, onSkip, error = null }) {
  return (
    <div style={{ ...G, display: "flex", flexDirection: "column", gap: 12 }}>
      <p style={{ margin: 0, color: T.ink, fontSize: 15 }}>Quer conectar seu banco para importar saldos e lançamentos?</p>
      {error ? (
        <p role="alert" style={{ margin: 0, color: T.red, fontSize: 13 }}>{error}</p>
      ) : null}
      <button type="button" onClick={onConnect} style={{ minHeight: 48, borderRadius: 12, border: "none", background: T.ink, color: "#fff", ...G, fontWeight: 600 }}>
        Conectar banco
      </button>
      <button type="button" onClick={onSkip} style={{ minHeight: 40, border: "none", background: "transparent", color: T.inkLight, ...G }}>
        Agora não
      </button>
    </div>
  );
}
