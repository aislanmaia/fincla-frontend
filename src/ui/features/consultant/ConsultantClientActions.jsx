import React from "react";

import { T } from "../../tokens";
import { G } from "../../typography";
import { useClientView } from "../clientView/clientViewContext.js";
import { Icon, useIsNarrow } from "./consultantUi";

/**
 * "Entrar no painel": the consultant opens the client's own panel (client view). `size`: "card" (full width, last row of
 * the card), "row" (the portfolio list) or "header" (the report's actions). The click never reaches the card or row.
 */
export function EnterPanelButton({ client, origin = "portfolio", size = "row" }) {
  const { enterClient } = useClientView();
  const phone = useIsNarrow(767);
  const label = `Entrar no painel de ${client.client_name}`;
  const box = {
    card: { width: "100%", height: phone ? 44 : 40, borderRadius: phone ? 10 : 9, fontSize: 13, fontWeight: 600, justifyContent: "center", gap: 8 },
    row: { height: 27, borderRadius: 7, padding: "0 10px", fontSize: 12, fontWeight: 600, gap: 6 },
    header: { padding: "9px 15px", borderRadius: 9, fontSize: 13, fontWeight: 700, gap: 6, border: `1px solid ${T.ink}` },
  }[size];
  return (
    <button
      type="button"
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        enterClient({ organizationId: client.organization_id, clientName: client.client_name, origin });
      }}
      style={{ ...G, display: "inline-flex", alignItems: "center", boxSizing: "border-box", border: "none", background: T.ink, color: "#fff", whiteSpace: "nowrap", cursor: "pointer", flexShrink: 0, ...box }}
    >
      Entrar no painel
      {size === "header" ? null : <Icon name="arrow-right" size={size === "row" ? 12 : 14} color="#fff" />}
    </button>
  );
}

/**
 * Ações inline de um cliente da carteira (RF.6, fiel à referência
 * `cons-clientes.jsx`): "Avaliar com IA" + "Mensagem" e, opcionalmente, "Abrir"
 * (seta). "Avaliar com IA" está ativo desde a entrega A1 do Consultor IA;
 * "Mensagem" segue **stub desabilitado "em breve"** (Trilha B / Frente B).
 * O wrapper para a propagação para não disparar o clique de abrir do card/linha
 * ao interagir aqui.
 *
 * `onEvaluate` ausente mantém o botão de IA desabilitado — assim uma superfície
 * que ainda não montou o drawer não oferece uma ação que não funciona.
 * `evaluateLocked` distingue "o plano não inclui" de "em breve": são motivos
 * diferentes para o mesmo botão apagado, e o consultor merece saber qual é.
 */
export function ConsultantClientActions({ enterClient: enterTarget, onOpen, onRelease, releaseLabel, onEvaluate, evaluateLocked = false, showOpen = false, pending = false, onRegenerate, radius = 8, pad = "7px 9px" }) {
  const neutral = { background: T.surface, border: `1px solid ${T.border}`, borderRadius: radius, padding: pad, display: "flex" };
  const canEvaluate = typeof onEvaluate === "function" && !evaluateLocked;
  const evaluateTitle = evaluateLocked
    ? "Avaliar com IA — disponível no plano Pro"
    : canEvaluate
      ? "Avaliar com IA"
      : "Avaliar com IA (em breve)";
  return (
    <div style={{ display: "flex", gap: 6, alignItems: "center" }} onClick={(e) => e.stopPropagation()}>
      {enterTarget && <EnterPanelButton client={enterTarget} size="row" />}
      {pending && (
        <button type="button" onClick={onRegenerate} title="Cliente ainda não definiu a senha — gerar novo link"
          style={{ ...neutral, background: T.amberLight, border: `1px solid ${T.amberBorder}`, cursor: "pointer" }}>
          <Icon name="clock" size={13} color={T.amber} />
        </button>
      )}
      <button type="button" onClick={canEvaluate ? onEvaluate : undefined} disabled={!canEvaluate}
        title={evaluateTitle}
        style={{ ...neutral, background: T.purpleLight, border: "none", cursor: canEvaluate ? "pointer" : "default", opacity: canEvaluate ? 1 : 0.6 }}>
        <Icon name="sparkles" size={13} color={T.purple} />
      </button>
      <button type="button" disabled title="Mensagem (em breve)" style={{ ...neutral, cursor: "default", opacity: 0.6 }}>
        <Icon name="message" size={13} color={T.inkMid} />
      </button>
      {onRelease && <button type="button" onClick={onRelease} aria-label={releaseLabel} title={releaseLabel} style={{ ...neutral, color: T.red, cursor: "pointer" }}>
        <Icon name="x" size={13} color={T.red} />
      </button>}
      {showOpen && (
        <button type="button" onClick={onOpen} title="Abrir" style={{ ...neutral, cursor: "pointer" }}>
          <Icon name="arrow-right" size={13} color={T.inkMid} />
        </button>
      )}
    </div>
  );
}
