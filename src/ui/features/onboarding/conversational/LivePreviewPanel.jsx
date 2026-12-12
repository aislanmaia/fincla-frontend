import React from "react";
import { T } from "../../../tokens";
import { G, S } from "../../../typography";
import { MOTIVES, LIFE_OPTIONS, STEPS, summaryRows, LATER_TEXT, NO_GOAL_TEXT, GOAL_AMOUNT_LATER_TEXT, brl } from "./flowModel.js";
import { ux } from "./uiScale.js";

const WAITING_TEXT = "Aguardando sua resposta";

/** Cada linha do painel: o passo (índice em STEPS) e o resumo que a representa. */
const ROWS = [
  { key: "motive", step: "motive", label: "Seu foco inicial" },
  { key: "account", step: "account" },
  { key: "card", step: "card" },
  { key: "income", step: "income" },
  { key: "goal", step: "goal" },
  { key: "life", step: "life", label: "Seu dia a dia" },
  { key: "categories", step: "categories" },
  { key: "whatsapp", step: "whatsapp" },
];

/** Respostas do usuário como pedaços curtos (cada um vira uma etiqueta). */
function chipsFor(key, state, row) {
  if (key === "life") return state.life.map((id) => LIFE_OPTIONS.find((o) => o.id === id)?.label).filter(Boolean);
  if (key === "motive") return state.motives.map((k) => MOTIVES.find((m) => m.key === k)?.label).filter(Boolean);
  if (!row.done) return [row.value];
  switch (key) {
    case "account": {
      const [name, type] = row.value.split(" · ");
      const bal = state.account.balance.trim() ? brl(state.account.balance) : "";
      return [name, type, bal].filter(Boolean);
    }
    case "card": {
      const c = state.card;
      const out = [c.nickname.trim(), `final ${c.last4}`];
      if (c.closingDay) out.push(`fecha dia ${Number(c.closingDay)}`);
      if (c.dueDay) out.push(`vence dia ${Number(c.dueDay)}`);
      return out;
    }
    case "income":
      return state.income.kind === "fixed" ? [`${brl(state.income.amount)}/mês`, `dia ${Number(state.income.day)}`] : [row.value];
    case "goal":
      return state.goal.amount.trim() ? [state.goal.name, brl(state.goal.amount)] : [state.goal.name, GOAL_AMOUNT_LATER_TEXT];
    case "categories":
      return row.value.split(", ");
    default:
      return [row.value];
  }
}

/**
 * Painel direito do desktop: "Seu Fincla está ficando assim". Prévia viva das escolhas e histórico: clicar numa etapa
 * já respondida volta a ela. Respostas em etiquetas discretas (peso normal; destaque só pelo fundo).
 * O véu `rgba(240,239,236,.55)` fica aqui (o fundo animado é de tela inteira, atrás das duas colunas).
 */
export function LivePreviewPanel({ state, onJump }) {
  const rows = summaryRows(state);
  const rowByKey = Object.fromEntries(rows.map((r) => [r.key, r]));
  const current = STEPS[state.step];
  const title = state.firstName ? `Finanças de ${state.firstName}` : "Minhas finanças";

  const cards = ROWS.map((def) => {
    const stepIndex = STEPS.indexOf(def.step);
    const base = def.key === "motive"
      ? { label: def.label, value: state.skipAll ? LATER_TEXT : state.motives.length ? "ok" : WAITING_TEXT, done: state.motives.length > 0 && !state.skipAll }
      : def.key === "life"
        ? { label: def.label, value: "ok", done: !state.skipAll && !state.skipped.life && state.life.length > 0 }
        : rowByKey[def.key];
    const active = current === def.step;
    const past = stepIndex < state.step || state.skipAll;
    const answered = def.key === "motive" || def.key === "life" ? base.done : base.done || (def.key === "goal" && state.goal.none);
    const showAnswer = answered && (past || (active && answered));
    let chips;
    if (def.key === "goal" && state.goal.none && (past || active)) chips = [NO_GOAL_TEXT];
    else if (showAnswer) chips = chipsFor(def.key, state, base);
    else if (past) chips = [LATER_TEXT];
    else chips = null;
    return { key: def.key, label: base.label, chips, past: past && !state.skipAll && stepIndex < state.step, active, stepIndex, later: chips && chips[0] === LATER_TEXT };
  });

  return (
    <aside
      aria-label="Seu Fincla está ficando assim"
      data-testid="live-preview"
      style={{ ...G, width: "clamp(400px, 22vw, 640px)", flexShrink: 0, minHeight: 0, overflowY: "auto", padding: `${ux(40)} ${ux(32)}`, background: "rgba(240,239,236,.55)", display: "flex", flexDirection: "column", gap: ux(10) }}
      className="fincla-scroll"
    >
      <div style={{ marginBottom: ux(6) }}>
        <div style={{ fontSize: ux(12), fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: T.inkMid }}>Seu Fincla está ficando assim</div>
        <h2 style={{ ...S, margin: `${ux(8)} 0 0`, fontSize: ux(34), lineHeight: 1.1, color: T.ink, fontWeight: 400 }}>{title}</h2>
      </div>
      {cards.map((c) => {
        const clickable = c.past && !c.active;
        const Tag = clickable ? "button" : "div";
        return (
          <Tag
            key={c.key}
            type={clickable ? "button" : undefined}
            data-testid={`preview-${c.key}`}
            data-active={c.active ? "true" : "false"}
            aria-label={clickable ? `Editar ${c.label}` : undefined}
            onClick={clickable ? () => onJump?.(c.stepIndex) : undefined}
            style={{ ...G, textAlign: "left", display: "flex", flexDirection: "column", gap: ux(8), padding: `${ux(14)} ${ux(18)}`, borderRadius: ux(18), background: T.surface, border: "none", boxShadow: c.active ? `0 0 0 1.5px ${T.blue}` : `0 0 0 1px ${T.border}`, opacity: c.chips || c.active ? 1 : 0.7, cursor: clickable ? "pointer" : "default" }}
          >
            <span style={{ fontSize: ux(12), fontWeight: 600, letterSpacing: ".08em", textTransform: "uppercase", color: c.active ? "#1D4ED8" : T.inkLight }}>{c.label}</span>
            {c.chips ? (
              <span style={{ display: "flex", flexWrap: "wrap", gap: ux(5) }}>
                {c.chips.map((t, i) => (
                  <span key={`${i}-${t}`} style={{ fontSize: ux(14), fontWeight: 500, lineHeight: 1.3, color: c.later ? T.inkMid : T.ink, background: c.later ? "#F3F4F6" : "#EFF4FF", border: c.later ? "1px dashed #CBD1DA" : "none", borderRadius: ux(8), padding: `${ux(4)} ${ux(10)}` }}>{t}</span>
                ))}
              </span>
            ) : (
              <span style={{ fontSize: ux(14), fontStyle: "italic", color: T.inkGhost }}>{WAITING_TEXT}</span>
            )}
          </Tag>
        );
      })}
    </aside>
  );
}
