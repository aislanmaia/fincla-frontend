import React from "react";
import { T } from "../../../tokens";
import { G, S } from "../../../typography";
import { LATER_TEXT, MOTIVES, STEPS, summaryRows } from "./flowModel.js";

const WAITING_TEXT = "Aguardando sua resposta";

/**
 * Painel direito do desktop: "Seu Fincla está ficando assim". Prévia viva das escolhas.
 * O véu `rgba(240,239,236,.55)` fica aqui (o fundo animado é de tela inteira, atrás das duas colunas).
 */
export function LivePreviewPanel({ state }) {
  const rows = summaryRows(state);
  const rowByKey = Object.fromEntries(rows.map((r) => [r.key, r]));
  const stepId = STEPS[state.step];
  const activeKey = { account: "account", card: "card", income: "incomeGoal", categories: "categories", whatsapp: "whatsapp" }[stepId];
  const reached = (id) => STEPS.indexOf(id) <= state.step;
  const title = state.firstName ? `Finanças de ${state.firstName}` : "Minhas finanças";

  const motives = state.motives.map((k) => MOTIVES.find((m) => m.key === k)?.label).filter(Boolean);
  const cards = [
    { key: "motive", label: "Seu foco inicial", value: state.skipAll ? LATER_TEXT : motives.length ? motives.join(" · ") : WAITING_TEXT, done: motives.length > 0 && !state.skipAll, active: stepId === "motive" },
    ...[
      ["account", "account"],
      ["card", "card"],
      ["income", "incomeGoal"],
      ["categories", "categories"],
      ["whatsapp", "whatsapp"],
    ].map(([stepKey, rowKey]) => {
      const row = rowByKey[rowKey];
      const value = row.done || reached(stepKey) && stepKey !== stepId || state.skipAll ? row.value : WAITING_TEXT;
      return { key: rowKey, label: row.label, value, done: row.done, active: activeKey === rowKey };
    }),
  ];

  return (
    <aside
      aria-label="Seu Fincla está ficando assim"
      data-testid="live-preview"
      style={{ ...G, width: 380, flexShrink: 0, minHeight: 0, overflowY: "auto", padding: "32px 28px", background: "rgba(240,239,236,.55)", display: "flex", flexDirection: "column", gap: 14 }}
      className="fincla-scroll"
    >
      <div>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.07em", textTransform: "uppercase", color: T.inkLight }}>Seu Fincla está ficando assim</div>
        <h2 style={{ ...S, margin: "6px 0 0", fontSize: 26, color: T.ink, fontWeight: 400 }}>{title}</h2>
      </div>
      {cards.map((c) => (
        <div
          key={c.key}
          data-testid={`preview-${c.key}`}
          data-active={c.active ? "true" : "false"}
          style={{ padding: 16, borderRadius: 16, background: T.surface, border: c.active ? `2px solid ${T.blue}` : `1px solid ${T.border}`, opacity: c.active || c.done ? 1 : 0.8 }}
        >
          <div style={{ fontSize: 12, fontWeight: 700, color: T.inkLight }}>{c.label}</div>
          <div style={{ marginTop: 4, fontSize: 15, color: c.done ? T.ink : T.inkGhost, lineHeight: 1.4 }}>{c.value}</div>
        </div>
      ))}
    </aside>
  );
}
