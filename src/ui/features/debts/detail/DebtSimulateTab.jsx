import React, { useEffect, useMemo, useState } from "react";

import { LocaleDatePicker } from "../../../components/LocaleDatePicker.jsx";
import { Btn, Card } from "../../../components/primitives.jsx";
import { SegmentedControl } from "../../../components/SegmentedControl.jsx";
import { APP_UI_LOCALE } from "../../../appLocale.js";
import { OPACITY, RADIUS, SPACE, T } from "../../../tokens";
import { MONEY_SIZES, TYPE } from "../../../typography";
import { fmtDate, fmtMoney, fmtMonthYear, fmtRate, amortizationLabel, ordinal } from "../model/debtFormat.js";
import { errorMessage, warningText } from "../model/debtMessages.js";
import { useRefetchOnDebtChange } from "../model/hooks/debtInvalidation.js";
import { usePayoffScenario } from "../model/hooks/usePayoffScenario.js";
import { DebtBalanceChart } from "../shared/DebtBalanceChart.jsx";
import { Field, MoneyField } from "../actions/actionsCommon.jsx";
import { UNAVAILABLE_REASON } from "../model/debtFormat.js";
import { detailMode } from "./debtDetailModel.js";
import { alternativeLine, inputProblem, remainingLabel, resultKind, resultSentences, scenarioBody } from "./simulatorModel.js";

const EMPTY = { amount: "", date: null, monthly: "", monthlyFrom: null, monthlyUntil: null, settleOn: null };
const linkBtn = { ...TYPE.link, color: T.blue, background: "none", border: 0, padding: 0, cursor: "pointer", textAlign: "left" };

function Locked({ isMobile, onAction }) {
  return (
    <Card data-spec="D-locked" style={{ display: "flex", flexDirection: "column", gap: SPACE[10] }}>
      <h3 style={{ ...TYPE.cardTitle, margin: 0, color: T.ink }}>Para simular, o Fincla precisa da taxa e do sistema de amortização</h3>
      <span style={{ ...TYPE.support, color: T.inkLight }}>{isMobile ? "Com o valor para quitar e as parcelas, o Fincla descobre a taxa sozinho." : "Os dois estão no contrato ou no app do banco. Sem eles, qualquer número de economia seria chute."}</span>
      <div style={{ display: "flex", gap: SPACE[8], flexWrap: "wrap" }}>
        <Btn variant="dark" small onClick={() => onAction?.("completeTerms")}>Completar termos</Btn>
        <Btn variant="outGray" small onClick={() => onAction?.("payoffQuote")}>Anotar valor para quitar</Btn>
      </div>
    </Card>
  );
}

function ScenarioCard({ spec, title, tag, summary, lines, installment, last, interest, warnings, selected, dim }) {
  return (
    <div data-spec={spec} style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: SPACE[6], padding: SPACE[14], borderRadius: RADIUS.panel, background: selected ? T.surface : T.bg, border: selected ? `2px solid ${T.ink}` : `1px solid ${T.border}`, opacity: dim ? OPACITY.forecast : 1 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: SPACE[8], alignItems: "baseline" }}>
        <span style={{ ...TYPE.drawerSubtitle, color: T.ink }}>{title}</span>
        {tag ? <span style={{ ...TYPE.stateTag, color: T.inkMid }}>{tag}</span> : null}
      </div>
      {lines.map(([k, v]) => <div key={k} style={{ display: "flex", justifyContent: "space-between", ...TYPE.rowMeta, color: T.inkLight }}><span>{k}</span><strong style={{ ...TYPE.rowName, color: T.ink }}>{v}</strong></div>)}
      <div style={{ display: "flex", justifyContent: "space-between", ...TYPE.rowMeta, color: T.inkLight }}><span>Parcela</span><strong style={{ ...MONEY_SIZES.row, color: T.ink }}>{installment}{last ? ` · a última ${last}` : ""}</strong></div>
      <div style={{ display: "flex", justifyContent: "space-between", ...TYPE.rowMeta, color: T.inkLight }}><span>{summary}</span><strong style={{ ...MONEY_SIZES.row, color: T.ink }}>{interest}</strong></div>
      {warnings.map((w, i) => <span key={i} style={{ ...TYPE.rowMeta, color: T.amberInk }}>{w}</span>)}
    </div>
  );
}

/** Aba Simular (B3.4 D30–D48). Nada grava; “Aplicar” abre o Pagamento extra (B6.1) pré-preenchido, com data = hoje. */
export function DebtSimulateTab(props) {
  // O modo muda sem remontar (desarquivar, desfazer quitação): cada modo é um componente, então nenhum hook fica depois de um return.
  const { debt, isMobile = false, onAction } = props;
  const mode = detailMode(debt);
  if (mode === "settled") return <span data-spec="D75" style={{ ...TYPE.support, color: T.inkLight }}>Dívida quitada: nada a simular.</span>;
  if (mode === "archived") return <span data-spec="D75" style={{ ...TYPE.support, color: T.inkLight }}>Dívida arquivada: nada a simular.</span>;
  if (mode === "declared") return <Locked isMobile={isMobile} onAction={onAction} />;
  return <SimulatorBody {...props} />;
}

function SimulatorBody({ debt, schedule, organizationId, today, isMobile = false, onAction, initial = null }) {
  const cur = debt.currency;
  const mode = detailMode(debt);
  const [inputs, setInputs] = useState({ ...EMPTY, date: today, monthlyFrom: today });
  const [objective, setObjective] = useState("reduce_term");
  const [more, setMore] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  useEffect(() => {
    if (initial?.settleOn) setInputs({ ...EMPTY, date: today, monthlyFrom: today, settleOn: initial.settleOn });
    else if (initial?.amount) setInputs((i) => ({ ...i, amount: initial.amount }));
  }, [initial]); // eslint-disable-line react-hooks/exhaustive-deps
  const problem = inputProblem(inputs, cur, today);
  const body = useMemo(() => (mode === "calculated" && !problem ? scenarioBody(inputs, cur) : null), [mode, problem, inputs, cur]);
  const run = usePayoffScenario({ organizationId, debtId: debt.id, body, enabled: mode === "calculated" });
  // Uma escrita (extra, quitação, saldo…) muda a dívida: o resultado em tela é de antes dela, então refaz o cálculo.
  useRefetchOnDebtChange({ organizationId, debtId: debt.id, reload: run.retry, enabled: mode === "calculated" });
  const set = (patch) => setInputs((i) => ({ ...i, ...patch }));

  const unavailable = mode === "unavailable";

  const data = run.data ?? run.previous ?? null;
  const supported = data?.supported !== false;
  const comparison = data?.scenarios?.[objective] ?? data?.scenarios?.reduce_term ?? null;
  const other = data?.scenarios?.[objective === "reduce_term" ? "reduce_payment" : "reduce_term"] ?? null;
  const kind = resultKind(body);
  const sentences = comparison ? resultSentences({ kind, objective: kind === "settle" ? "reduce_term" : objective, comparison, other, body, debt }) : null;
  const err = run.status === "error" ? { ...errorMessage(run.error?.cause, { currency: cur }), code: run.error?.code } : null;
  const timeout = err?.code === "DEBT_SIMULATION_TIMEOUT";
  const exceeds = err?.code === "PREPAYMENT_EXCEEDS_BALANCE";
  const networkOnly = err && !timeout && !exceeds && err.text === errorMessage({}).text;
  const calculating = run.status === "loading";
  const retryAfter = err?.retryAfterSeconds ?? null;
  useEffect(() => {
    if (!timeout || !retryAfter) { setCooldown(false); return undefined; }
    setCooldown(true);
    const t = setTimeout(() => setCooldown(false), retryAfter * 1000);
    return () => clearTimeout(t);
  }, [timeout, retryAfter, run.status]);
  const onlyOneOff = kind === "one_off" && body && !inputs.settleOn && !(inputs.monthly && String(inputs.monthly).trim());
  const oneOffOn = body?.extra_payments?.find((e) => e.type === "one_off")?.on ?? inputs.date;
  const altLine = kind === "one_off" || kind === "monthly" ? alternativeLine(other, objective, debt) : null;
  const dimmed = calculating && Boolean(data);
  const lbl = remainingLabel(kind, oneOffOn, schedule);
  const baseWarn = (comparison?.base_warnings ?? []).map((w) => warningText(w, { currency: cur })).filter(Boolean);
  const altWarn = (comparison?.alternative_warnings ?? []).map((w) => warningText(w, { currency: cur })).filter(Boolean);
  const neutral = (data?.calculation?.warnings ?? []).map((w) => warningText(w, { currency: cur })).filter(Boolean);
  const sideCard = (alt) => {
    const s = alt ? comparison.alternative : comparison.base;
    const newInstallment = alt ? comparison.delta.new_installment : debt.installment_amount;
    return (
      <ScenarioCard key={alt ? "alt" : "base"} spec={alt ? "D39" : "D38"} title={alt ? "Com o extra" : "Hoje"} selected={alt} dim={dimmed}
        tag={alt && body?.extra_payments?.[0] ? `${fmtMoney({ amount: body.extra_payments[0].amount, currency: cur })}${body.extra_payments[0].on ? ` em ${fmtDate(body.extra_payments[0].on).slice(0, 5)}` : ""}` : null}
        lines={[["Termina em", fmtMonthYear(s.payoff_date)], [isMobile ? lbl.replace("Parcelas depois da", "Depois da").replace("Parcelas que faltam", "Faltam") : lbl, String(s.remaining_payments)]]}
        installment={fmtMoney(newInstallment, cur)} last={s.last_installment ? fmtMoney(s.last_installment, cur) : null} summary={isMobile ? "Juros a correr" : "Juros que ainda vão correr"} interest={fmtMoney(s.future_interest, cur)}
        warnings={alt ? altWarn : baseWarn} />
    );
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "2fr 3fr", gap: SPACE[16], alignItems: "start" }}>
      <Card data-spec="D30" style={{ display: "flex", flexDirection: "column", gap: SPACE[12] }}>
        <h3 style={{ ...TYPE.cardTitle, margin: 0, color: T.ink }}>E se eu pagar um extra?</h3>
        <div data-spec="D31"><MoneyField label="Valor extra" value={inputs.amount} onChange={(v) => set({ amount: v, settleOn: null })} currency={cur} isMobile={isMobile} disabled={unavailable} /></div>
        <div data-spec="D32"><Field label="Quando" hint={(schedule?.rows ?? []).some((r) => r.due_date === inputs.date) ? `junto com a ${ordinal((schedule.rows.find((r) => r.due_date === inputs.date)).number)} parcela` : null}>
          <LocaleDatePicker value={inputs.date} onChange={(d) => set({ date: d })} min={today} locale={APP_UI_LOCALE} variant={isMobile ? "mobile" : "desktop"} ariaLabel="Quando" disabled={unavailable} />
        </Field></div>
        {isMobile && !more ? <button type="button" style={linkBtn} onClick={() => setMore(true)}>Extra todo mês ou quitar numa data ›</button> : (
          <>
            <div data-spec="D33" style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}>
              <MoneyField label="Extra todo mês · opcional" ariaLabel="Extra todo mês" value={inputs.monthly} onChange={(v) => set({ monthly: v, settleOn: null })} currency={cur} isMobile={isMobile} placeholder="R$ —" disabled={unavailable} />
              <Field label="a partir de"><LocaleDatePicker value={inputs.monthlyFrom} onChange={(d) => set({ monthlyFrom: d })} min={today} locale={APP_UI_LOCALE} variant={isMobile ? "mobile" : "desktop"} ariaLabel="a partir de" disabled={unavailable} /></Field>
              <Field label="até"><LocaleDatePicker value={inputs.monthlyUntil ?? ""} onChange={(d) => set({ monthlyUntil: d })} min={today} locale={APP_UI_LOCALE} variant={isMobile ? "mobile" : "desktop"} ariaLabel="até" disabled={unavailable} /></Field>
            </div>
            <div data-spec="D35" style={{ display: "flex", flexDirection: "column", gap: SPACE[6] }}>
              <span style={{ ...TYPE.link, color: T.ink }}>Ou: quitar tudo em · opcional</span>
              <LocaleDatePicker value={inputs.settleOn ?? ""} onChange={(d) => setInputs({ ...EMPTY, date: today, monthlyFrom: today, settleOn: d })} min={today} locale={APP_UI_LOCALE} variant={isMobile ? "mobile" : "desktop"} ariaLabel="Escolher uma data" disabled={unavailable} />
              <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>mostra quanto juntar até lá, pelo contrato</span>
            </div>
          </>
        )}
        <div data-spec="D34" style={{ display: "flex", flexDirection: "column", gap: SPACE[6] }}>
          <span style={{ ...TYPE.link, color: T.ink }}>O extra serve para</span>
          <SegmentedControl ariaLabel="O extra serve para" size={isMobile ? "mobile" : "desktop"} value={objective} onChange={setObjective}
            options={[{ value: "reduce_term", label: isMobile ? "Menos parcelas" : "Diminuir o número de parcelas" }, { value: "reduce_payment", label: isMobile ? "Parcela menor" : "Diminuir o valor da parcela" }]} />
        </div>
        <div data-spec="D36" style={{ background: T.bg, borderRadius: RADIUS.panel, padding: SPACE[12], display: "flex", flexDirection: "column", gap: SPACE[4] }}>
          {isMobile ? null : <span style={{ ...TYPE.supportStrong, color: T.ink }}>Premissas</span>}
          <span style={{ ...TYPE.support, color: T.inkLight }}>{`${isMobile ? "Taxa" : "Considera a taxa"} fixa de ${fmtRate(debt.rate, { style: "long" })}, ${amortizationLabel(debt.amortization)}.`}</span>
          <span style={{ ...TYPE.support, color: T.inkLight }}>Não é proposta do banco. Multa de antecipação: não informada.</span>
          {isMobile ? null : <span style={{ ...TYPE.support, color: T.inkLight }}>O extra abate o valor emprestado; os juros futuros caem junto.</span>}
          {neutral.map((n, i) => <span key={i} style={{ ...TYPE.support, color: T.inkLight }}>{n}</span>)}
        </div>
        {unavailable ? <span data-spec="D79" style={{ ...TYPE.rowMeta, color: T.inkLight }}>{UNAVAILABLE_REASON}</span> : (
          <div style={{ display: "flex", flexDirection: "column", gap: SPACE[6], ...(isMobile ? { position: "sticky", bottom: SPACE[8] } : null) }}>
            {onlyOneOff ? (
              <>
                <div style={{ display: "flex", gap: SPACE[8] }}>
                  <Btn variant="dark" size={isMobile ? "xl" : "lg"} full={isMobile} disabled={!body || calculating || Boolean(err)} data-spec="D42" onClick={() => onAction?.("prepayment", { initial: { amount: inputs.amount, application: objective } })}>{calculating ? "Calculando…" : "Aplicar esta amortização"}</Btn>
                  <Btn variant="ghost" data-spec="D43" onClick={() => { setInputs({ ...EMPTY, date: today, monthlyFrom: today }); setMore(false); }}>Limpar</Btn>
                </div>
                {isMobile ? null : <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>Abre a confirmação do pagamento extra (conta e data). Nada é gravado antes dela.</span>}
              </>
            ) : <Btn variant="ghost" data-spec="D43" onClick={() => { setInputs({ ...EMPTY, date: today, monthlyFrom: today }); setMore(false); }}>Limpar</Btn>}
          </div>
        )}
      </Card>
      <div aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: SPACE[12] }}>
        {problem ? <span style={{ ...TYPE.note, color: T.redDeep }}>{problem}</span> : null}
        {!body && !problem ? <span style={{ ...TYPE.support, color: T.inkLight }}>Digite um valor extra para ver quanto economiza.</span> : null}
        {err ? (
          <div data-spec="D48" role="alert" style={{ display: "flex", flexDirection: "column", gap: SPACE[8], alignItems: "flex-start", ...TYPE.note, color: T.redDeep }}>
            <span>{timeout ? err.text : exceeds ? err.text : networkOnly || !err.text ? "Não foi possível calcular agora." : err.text}</span>
            {exceeds ? <Btn variant="outGray" small onClick={() => onAction?.("settle")}>Quitar</Btn> : <Btn variant="outGray" small disabled={timeout && cooldown} onClick={run.retry}>Tentar de novo</Btn>}
          </div>
        ) : null}
        {!err && body && data && !supported ? <span style={{ ...TYPE.support, color: T.inkLight }}>{unavailable ? UNAVAILABLE_REASON : "O Fincla não consegue simular esta dívida agora."}</span> : null}
        {!err && body && comparison && sentences ? (
          <>
            {run.slow ? <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>Contas longas levam alguns segundos.</span> : null}
            {kind === "settle" ? (
              <Card data-spec="D46" style={{ opacity: dimmed ? OPACITY.forecast : 1, display: "flex", flexDirection: "column", gap: SPACE[6] }}>
                <span style={{ ...TYPE.kpiLabel, color: T.inkLight }}>{sentences.head}</span>
                <span style={{ ...MONEY_SIZES.metric, color: T.ink }}>{sentences.value}</span>
                <span style={{ ...TYPE.support, color: T.inkLight }}>{sentences.sub}</span>
                {sentences.until ? <span style={{ ...TYPE.rowText, color: T.ink }}>{sentences.until}</span> : null}
                <span style={{ ...TYPE.rowText, color: T.ink }}>{sentences.forgone}</span>
              </Card>
            ) : (
              <>
                <div data-spec={kind === "monthly" ? "D44" : objective === "reduce_payment" ? "D45" : "D37"} style={{ background: T.greenLight, borderRadius: RADIUS.panel, padding: SPACE[14], display: "flex", flexDirection: "column", gap: SPACE[2], opacity: dimmed ? OPACITY.forecast : 1 }}>
                  <span style={{ ...MONEY_SIZES.figure, color: T.ink }}>{sentences.head}</span>
                  {sentences.sub ? <span style={{ ...TYPE.support, color: T.inkLight }}>{sentences.sub}</span> : null}
                </div>
                {Number(comparison.delta.interest_saved?.amount) === 0 ? null : (
                  <>
                    <div style={{ display: "flex", gap: SPACE[10] }}>{sideCard(false)}{sideCard(true)}</div>
                    <div data-spec="D40">
                      <DebtBalanceChart currency={cur} isMobile={isMobile}
                        series={[{ label: "Com o extra · juros a correr", color: T.blue, points: comparison.alternative.balance_series ?? [], value: fmtMoney(comparison.alternative.future_interest, cur) },
                          { label: "Hoje · juros a correr", color: T.inkGhost, points: comparison.base.balance_series ?? [], value: fmtMoney(comparison.base.future_interest, cur) }]}
                        ariaLabel={`Quanto falta do valor emprestado: hoje, ${fmtMoney(comparison.base.future_interest, cur)} de juros a correr; com o extra, ${fmtMoney(comparison.alternative.future_interest, cur)}`} />
                    </div>
                  </>
                )}
                {altLine ? <button type="button" data-spec="D41" style={{ ...TYPE.rowText, color: T.ink, background: "none", border: 0, padding: 0, textAlign: "left", cursor: "pointer" }} onClick={() => setObjective(altLine.target)}><strong style={TYPE.drawerSubtitle}>{altLine.lead}</strong>{altLine.rest}</button> : null}
              </>
            )}
          </>
        ) : null}
        {calculating && !data ? <span data-spec="D47" style={{ ...TYPE.support, color: T.inkLight }}>Calculando…</span> : null}
      </div>
    </div>
  );
}

