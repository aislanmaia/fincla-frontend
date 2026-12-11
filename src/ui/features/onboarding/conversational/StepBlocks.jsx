import React, { useState } from "react";
import { T } from "../../../tokens";
import { G, NUM } from "../../../typography";
import { AnaBubble, UserBubble } from "./ChatBubbles.jsx";
import { ChoiceBubbles } from "./ChoiceBubbles.jsx";
import { ChipSelect, DayPicker, FormCard, TextField } from "./OnboardingFields.jsx";
import { WhatsAppStep } from "./WhatsAppStep.jsx";
import {
  ACCOUNT_TYPES,
  ACTIONS,
  CARD_BRANDS,
  CATEGORY_OPTIONS,
  CLOSING_DAY_CHIPS,
  DEFAULT_CATEGORIES_TEXT,
  DUE_DAY_CHIPS,
  GOAL_OPTIONS,
  INCOME_DAY_CHIPS,
  LATER_TEXT,
  MOTIVES,
  accountErrors,
  cardErrors,
  incomeErrors,
  goalErrors,
  summaryRows,
  brl,
} from "./flowModel.js";

const labelOf = (list, key, prop = "value") => list.find((x) => x[prop] === key)?.label ?? "";

/** Respostas do usuário já dadas, em texto (cada item vira um balão do usuário). */
export function answersFor(stepId, state) {
  switch (stepId) {
    case "motive":
      if (state.skipAll) return ["Prefiro configurar por conta própria"];
      return state.motives.length ? state.motives.map((k) => labelOf(MOTIVES, k, "key")) : ["Pular por agora"];
    case "account": {
      if (state.skipped.account) return [LATER_TEXT];
      const a = state.account;
      return [`${a.name.trim()} · ${labelOf(ACCOUNT_TYPES, a.type)} · saldo ${brl(a.balance)}`];
    }
    case "card": {
      if (state.skipped.card) return [LATER_TEXT];
      const c = state.card;
      if (c.hasCard === false) return ["Não uso cartão"];
      if (c.hasCard === true) {
        return [
          `${c.nickname.trim()} · ${labelOf(CARD_BRANDS, c.brand)} · final ${c.last4}`,
          `Fecha dia ${c.closingDay}, vence dia ${c.dueDay}${c.limit.trim() ? ` · limite ${brl(c.limit)}` : ""}`,
        ];
      }
      return [];
    }
    case "income": {
      if (state.skipped.income) return [LATER_TEXT];
      const out = [];
      const i = state.income;
      if (i.kind === "fixed") out.push(`Sim, um valor fixo: ${brl(i.amount)}, dia ${i.day}`);
      else if (i.kind === "varies") out.push("Varia todo mês");
      else if (i.kind === "skip") out.push("Prefiro não informar");
      if (state.goal.name) out.push(state.goal.amount.trim() ? `${state.goal.name}: ${brl(state.goal.amount)}` : state.goal.name);
      return out;
    }
    case "categories":
      if (state.skipped.categories) return [DEFAULT_CATEGORIES_TEXT];
      return [state.categories.map((id) => labelOf(CATEGORY_OPTIONS, id, "id")).join(", ")];
    case "whatsapp":
      return [state.whatsappActive ? "WhatsApp conectado" : "Conectar depois"];
    default:
      return [];
  }
}

function Answers({ stepId, state }) {
  return answersFor(stepId, state).map((text, i) => <UserBubble key={`${i}-${text}`}>{text}</UserBubble>);
}

function ChangeLink({ onClick, children = "Mudar resposta" }) {
  return (
    <div style={{ display: "flex", justifyContent: "flex-end" }}>
      <button type="button" onClick={onClick} style={{ ...G, minHeight: 32, border: "none", background: "transparent", color: T.inkLight, fontSize: 12, textDecoration: "underline", cursor: "pointer" }}>
        {children}
      </button>
    </div>
  );
}

/** Aplica a diferença entre duas listas como toggles do reducer. */
function applyMultiChange(prev, next, toggle) {
  next.filter((x) => !prev.includes(x)).forEach(toggle);
  prev.filter((x) => !next.includes(x)).forEach(toggle);
}

const bold = (t) => <strong style={{ fontWeight: 700 }}>{t}</strong>;

/* ─── 1. Motivo ───────────────────────────────────────────── */
export function MotiveStep({ state, dispatch, active, isMobile }) {
  return (
    <>
      <AnaBubble>O que te trouxe até aqui? Pode escolher mais de uma.</AnaBubble>
      {active ? (
        <ChoiceBubbles
          label="O que te trouxe até aqui?"
          multiple
          hideConfirm
          isMobile={isMobile}
          options={MOTIVES.map((m) => ({ value: m.key, label: m.label }))}
          value={state.motives}
          onChange={(next) => applyMultiChange(state.motives, next, (key) => dispatch({ type: ACTIONS.TOGGLE_MOTIVE, key }))}
        />
      ) : (
        <Answers stepId="motive" state={state} />
      )}
    </>
  );
}

/* ─── 2. Conta ────────────────────────────────────────────── */
export function AccountStep({ state, dispatch, active, onEnter, isMobile }) {
  const [touched, setTouched] = useState({});
  const errors = accountErrors(state);
  const patch = (p) => dispatch({ type: ACTIONS.PATCH_ACCOUNT, patch: p });
  const touch = (k) => () => setTouched((t) => ({ ...t, [k]: true }));
  return (
    <>
      <AnaBubble>Pra começar, vamos criar sua primeira conta. Como quer chamar e qual o saldo atual?</AnaBubble>
      {active ? (
        <FormCard label="Dados da conta">
          <TextField id="ob-account-name" label="Nome da conta" value={state.account.name} onChange={(v) => patch({ name: v })} placeholder="Ex: Nubank, Itaú..." error={touched.name ? errors.name : ""} onBlur={touch("name")} onEnter={onEnter} />
          <ChipSelect label="Tipo" value={state.account.type} onChange={(v) => patch({ type: v })} options={ACCOUNT_TYPES} isMobile={isMobile} />
          <TextField id="ob-account-balance" label="Saldo inicial (R$)" value={state.account.balance} onChange={(v) => patch({ balance: v })} inputMode="decimal" placeholder="0,00" prefix="R$" error={touched.balance && state.account.balance.trim() ? errors.balance : ""} onBlur={touch("balance")} onEnter={onEnter} />
        </FormCard>
      ) : (
        <Answers stepId="account" state={state} />
      )}
    </>
  );
}

/* ─── 3. Cartão (conversa: apelido, bandeira, 4 dígitos, fecha/vence, limite) ─── */
export const CARD_QUESTIONS = [
  "Como quer chamar esse cartão? Um apelido, como Nubank ou Itaú.",
  "Qual é a bandeira?",
  "Quais são os 4 últimos dígitos? Se não souber, coloque qualquer número, ex.: 0000, e corrija depois em Cartões.",
  "Em que dia a fatura fecha e em que dia vence?",
  "Quer informar o limite? É opcional.",
];

export function cardSubAnswer(sub, c) {
  switch (sub) {
    case 0: return c.nickname.trim();
    case 1: return labelOf(CARD_BRANDS, c.brand);
    case 2: return `Final ${c.last4}`;
    case 3: return `Fecha dia ${c.closingDay}, vence dia ${c.dueDay}`;
    default: return c.limit.trim() ? brl(c.limit) : "Sem limite";
  }
}

export function CardStep({ state, dispatch, active, isMobile, cardSub, setCardSub, onEnter }) {
  const [touched, setTouched] = useState({});
  const c = state.card;
  const errors = cardErrors(state);
  const patch = (p) => dispatch({ type: ACTIONS.PATCH_CARD, patch: p });
  const touch = (k) => () => setTouched((t) => ({ ...t, [k]: true }));

  if (!active) {
    return (
      <>
        <AnaBubble>Você usa cartão de crédito? Se usar, me conta quando fecha e vence.</AnaBubble>
        <Answers stepId="card" state={state} />
      </>
    );
  }

  const subs = [];
  if (c.hasCard === true) {
    for (let i = 0; i <= cardSub; i += 1) {
      subs.push(<AnaBubble key={`q${i}`}>{CARD_QUESTIONS[i]}</AnaBubble>);
      if (i < cardSub) {
        subs.push(<UserBubble key={`a${i}`}>{cardSubAnswer(i, c)}</UserBubble>);
      } else if (i === 0) {
        subs.push(<FormCard key="in" label="Resposta: apelido"><TextField id="ob-card-nick" label="Apelido do cartão" value={c.nickname} onChange={(v) => patch({ nickname: v })} placeholder="Ex: Nubank" autoFocus onEnter={onEnter} /></FormCard>);
      } else if (i === 1) {
        subs.push(
          <ChoiceBubbles key="in" label="Bandeira" isMobile={isMobile} options={CARD_BRANDS} value={c.brand || null} onChange={(brand) => { patch({ brand }); setCardSub(2); }} />,
        );
      } else if (i === 2) {
        subs.push(
          <FormCard key="in" label="Resposta: 4 dígitos">
            <TextField id="ob-card-last4" label="Últimos 4 dígitos" value={c.last4} onChange={(v) => patch({ last4: v.replace(/\D/g, "").slice(0, 4) })} inputMode="numeric" maxLength={4} placeholder="0000" autoFocus error={touched.last4 && c.last4 ? errors.last4 : ""} onBlur={touch("last4")} onEnter={onEnter} />
          </FormCard>,
        );
      } else if (i === 3) {
        subs.push(
          <FormCard key="in" label="Resposta: fechamento e vencimento">
            <DayPicker idPrefix="ob-card-closing" label="Fecha no dia" chips={CLOSING_DAY_CHIPS} value={String(c.closingDay)} onChange={(v) => patch({ closingDay: v })} error={c.closingDay !== "" && errors.closingDay ? errors.closingDay : ""} isMobile={isMobile} />
            <DayPicker idPrefix="ob-card-due" label="Vence no dia" chips={DUE_DAY_CHIPS} value={String(c.dueDay)} onChange={(v) => patch({ dueDay: v })} error={c.dueDay !== "" && errors.dueDay ? errors.dueDay : ""} isMobile={isMobile} />
          </FormCard>,
        );
      } else {
        subs.push(
          <FormCard key="in" label="Resposta: limite">
            <TextField id="ob-card-limit" label="Limite (opcional)" value={c.limit} onChange={(v) => patch({ limit: v })} inputMode="decimal" prefix="R$" placeholder="0,00" error={c.limit.trim() ? errors.limit : ""} onEnter={onEnter} />
          </FormCard>,
        );
      }
    }
  }

  return (
    <>
      <AnaBubble>Você usa cartão de crédito? Se usar, me conta quando fecha e vence.</AnaBubble>
      <ChoiceBubbles
        label="Você usa cartão de crédito?"
        isMobile={isMobile}
        options={[{ value: true, label: "Sim, uso cartão" }, { value: false, label: "Não uso cartão" }]}
        value={c.hasCard}
        onChange={(v) => patch({ hasCard: v })}
      />
      {c.hasCard !== null ? <ChangeLink onClick={() => { patch({ hasCard: null }); setCardSub(0); }} /> : null}
      {c.hasCard === false ? <AnaBubble>Sem problemas! Se quiser cadastrar um cartão depois, é só avisar no Fincla.</AnaBubble> : null}
      {subs}
    </>
  );
}

/* ─── 4. Renda e meta ─────────────────────────────────────── */
const INCOME_KINDS = [
  { value: "fixed", label: "Sim, um valor fixo" },
  { value: "varies", label: "Varia todo mês" },
  { value: "skip", label: "Prefiro não informar" },
];

export function IncomeStep({ state, dispatch, active, isMobile, onEnter }) {
  const i = state.income;
  const iErr = incomeErrors(state);
  const gErr = goalErrors(state);
  const patchIncome = (p) => dispatch({ type: ACTIONS.PATCH_INCOME, patch: p });
  const patchGoal = (p) => dispatch({ type: ACTIONS.PATCH_GOAL, patch: p });

  if (!active) {
    return (
      <>
        <AnaBubble>Cai algum dinheiro todo mês, tipo salário?</AnaBubble>
        <Answers stepId="income" state={state} />
      </>
    );
  }
  return (
    <>
      <AnaBubble>Cai algum dinheiro todo mês, tipo salário?</AnaBubble>
      <ChoiceBubbles label="Renda mensal" isMobile={isMobile} options={INCOME_KINDS} value={i.kind} onChange={(kind) => patchIncome({ kind })} />
      {i.kind !== null ? <ChangeLink onClick={() => patchIncome({ kind: null })} /> : null}
      {i.kind === "fixed" ? (
        <FormCard label="Resposta: renda fixa">
          <TextField id="ob-income-amount" label="Valor por mês" value={i.amount} onChange={(v) => patchIncome({ amount: v })} inputMode="decimal" prefix="R$" placeholder="0,00" error={i.amount.trim() ? iErr.amount : ""} onEnter={onEnter} />
          <DayPicker idPrefix="ob-income-day" label="Cai no dia" chips={INCOME_DAY_CHIPS} value={String(i.day)} onChange={(v) => patchIncome({ day: v })} error={i.day !== "" ? iErr.day : ""} isMobile={isMobile} />
        </FormCard>
      ) : null}
      {i.kind === "varies" ? <AnaBubble>Sem problema! A gente acompanha conforme for entrando.</AnaBubble> : null}
      {i.kind === "skip" ? <AnaBubble>Tudo bem! Você pode preencher isso depois.</AnaBubble> : null}
      {i.kind !== null ? (
        <>
          <AnaBubble>E qual é a sua meta principal agora?</AnaBubble>
          <ChoiceBubbles label="Meta principal" inline isMobile={isMobile} options={GOAL_OPTIONS.map((g) => ({ value: g, label: g }))} value={state.goal.name || null} onChange={(name) => patchGoal({ name })} />
          {state.goal.name ? (
            <>
              <ChangeLink onClick={() => patchGoal({ name: "", amount: "" })} />
              <FormCard label="Resposta: valor da meta">
                <TextField id="ob-goal-amount" label="Valor da meta" value={state.goal.amount} onChange={(v) => patchGoal({ amount: v })} inputMode="decimal" prefix="R$" placeholder="0,00" error={state.goal.amount.trim() ? gErr.amount : ""} onEnter={onEnter} />
              </FormCard>
            </>
          ) : null}
        </>
      ) : null}
    </>
  );
}

/* ─── 5. Categorias ───────────────────────────────────────── */
export function CategoriesStep({ state, dispatch, active, isMobile }) {
  return (
    <>
      <AnaBubble>Quais categorias fazem parte do seu mês? Toque para ligar ou desligar.</AnaBubble>
      {active ? (
        <>
          <ChoiceBubbles
            label="Categorias"
            multiple
            inline
            hideConfirm
            isMobile={isMobile}
            options={CATEGORY_OPTIONS.map((c) => ({ value: c.id, label: c.label }))}
            value={state.categories}
            onChange={(next) => applyMultiChange(state.categories, next, (id) => dispatch({ type: ACTIONS.TOGGLE_CATEGORY, id }))}
          />
          <div aria-live="polite" style={{ ...G, ...NUM, textAlign: "right", fontSize: 12, color: T.inkLight }}>
            {state.categories.length} {state.categories.length === 1 ? "selecionada" : "selecionadas"}
          </div>
        </>
      ) : (
        <Answers stepId="categories" state={state} />
      )}
    </>
  );
}

/* ─── 6. WhatsApp ─────────────────────────────────────────── */
export function WhatsAppBlock({ state, dispatch, active, isMobile, ensureOrganization, onGrow }) {
  return (
    <>
      <AnaBubble>Quer registrar gastos conversando comigo no WhatsApp? Me diga o seu número e eu te mando um código para confirmar.</AnaBubble>
      {active ? (
        <WhatsAppStep
          ensureOrganization={ensureOrganization}
          onGrow={onGrow}
          isMobile={isMobile}
          onActiveChange={(on) => dispatch({ type: ACTIONS.SET_WHATSAPP_ACTIVE, active: on })}
        />
      ) : (
        <Answers stepId="whatsapp" state={state} />
      )}
    </>
  );
}

/* ─── 7. Pronto ───────────────────────────────────────────── */
const GREEN = { bg: "#ECFDF5", border: "#A7F3D0", ink: "#065F46", accent: "#047857" };

export function InviteCard({ invite }) {
  const { open, email, status, setEmail, onEnter, setOpen, disabled } = invite;
  return (
    <div data-testid="invite-card" style={{ ...G, alignSelf: "stretch", display: "flex", flexDirection: "column", gap: 12, background: GREEN.bg, border: `1px solid ${GREEN.border}`, borderRadius: 16, padding: "12px 14px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div aria-hidden="true" style={{ width: 40, height: 40, borderRadius: "50%", overflow: "hidden", position: "relative", flex: "none", background: "linear-gradient(160deg,#34D399,#047857)" }}>
          <img src="/ana/convidando.webp" alt="" draggable={false} style={{ position: "absolute", width: 100, left: -30, top: -4 }} />
        </div>
        <span style={{ flex: 1, fontSize: 14, lineHeight: 1.4, color: GREEN.ink }}>
          {open ? "Quem você quer convidar? Eu mando o convite assim que o seu Fincla estiver salvo." : "Quer organizar junto com alguém da família?"}
        </span>
        {!open ? (
          <button type="button" disabled={disabled} onClick={() => setOpen(true)} style={{ ...G, minHeight: 40, padding: "0 14px", border: "none", borderRadius: 10, background: "#fff", color: GREEN.accent, fontSize: 13, fontWeight: 700, cursor: disabled ? "default" : "pointer" }}>
            Convidar
          </button>
        ) : null}
      </div>
      {open ? (
        <>
          <TextField id="ob-invite-email" label="E-mail da pessoa" type="email" inputMode="email" value={email} onChange={setEmail} placeholder="nome@email.com" autoFocus error={status === "invalid" ? "Confira o e-mail." : ""} onEnter={onEnter} />
          <button type="button" disabled={disabled} onClick={() => setOpen(false)} style={{ ...G, alignSelf: "flex-end", minHeight: 36, border: "none", background: "transparent", color: GREEN.ink, fontSize: 13, fontWeight: 600, textDecoration: "underline", cursor: "pointer" }}>
            Agora não
          </button>
        </>
      ) : null}
    </div>
  );
}

export function DoneStep({ state, errorMessage, nothingDone = false }) {
  const rows = summaryRows(state);
  return (
    <>
      {nothingDone ? (
        <AnaBubble>
          <div style={{ fontSize: 17, marginBottom: 6 }}>{state.firstName ? `Tudo bem, ${state.firstName}!` : "Tudo bem!"}</div>
          Você configura do seu jeito. Quando quiser, é só abrir o Fincla e me chamar: eu te ajudo com a conta, o cartão e o resto.
        </AnaBubble>
      ) : (
        <AnaBubble>
          <div style={{ fontSize: 17, marginBottom: 6 }}>{state.firstName ? `Prontinho, ${state.firstName}!` : "Prontinho!"}</div>
          Seu Fincla já está com a sua cara. Olha o que ficou pronto:
        </AnaBubble>
      )}
      {nothingDone ? null : (
        <div role="list" aria-label="Resumo" style={{ ...G, alignSelf: "stretch", background: T.surface, border: `1px solid ${T.border}`, borderRadius: 16, overflow: "hidden" }}>
          {rows.map((r, idx) => (
            <div key={r.key} role="listitem" data-done={r.done ? "true" : "false"} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 14px", borderTop: idx ? `1px solid ${T.border}` : "none", fontSize: 14 }}>
              <span style={{ color: T.inkLight, fontWeight: 600 }}>{r.label}</span>
              <span style={{ color: r.done ? T.ink : T.inkGhost, textAlign: "right" }}>{r.value}</span>
            </div>
          ))}
        </div>
      )}
      {errorMessage ? (
        <div role="alert" style={{ ...G, padding: "10px 14px", borderRadius: 12, background: T.redLight, color: T.redDeep, fontSize: 14 }}>
          Não foi possível concluir agora. {errorMessage}
        </div>
      ) : null}
    </>
  );
}

/* ─── 0. Boas-vindas (sem pergunta, como no Canvas) ───────── */
const WELCOME_CHIPS = ["Conta", "Cartão", "Renda", "Categorias", "WhatsApp"];
export function WelcomeStep({ state }) {
  return (
    <div style={{ ...G, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 16, padding: "0 12px" }}>
      <h1 className="fincla-ob-in" style={{ margin: "6px 0 0", fontSize: 28, fontWeight: 800, lineHeight: 1.15, letterSpacing: "-.02em", color: T.ink }}>
        {state.firstName ? `Oi, ${state.firstName}! Sou a ` : "Oi! Sou a "}
        <span style={{ fontFamily: "'Instrument Serif', serif", fontStyle: "italic", fontWeight: 400, fontSize: 32 }}>Ana</span>.
      </h1>
      <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5, color: T.inkMid }}>
        Vou te fazer algumas perguntas rápidas para deixar o Fincla com a sua cara. Leva uns 2 minutos.
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
        {WELCOME_CHIPS.map((c) => (
          <span key={c} style={{ fontSize: 13, fontWeight: 600, color: T.inkMid, background: T.surface, border: `1px solid ${T.border}`, borderRadius: 99, padding: "6px 12px" }}>{c}</span>
        ))}
      </div>
    </div>
  );
}
