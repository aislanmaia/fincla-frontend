import React from "react";

import { Badge, Card } from "../../components/primitives";
import { T } from "../../tokens";
import { G } from "../../typography";
import { fmtSgn } from "../../formatters";
import { HealthRing, Icon } from "./consultantUi";
import { UNCERTAIN_HINT, UncertainBadge } from "./UncertainBadge";
import { LateDebtBadge } from "./LateDebtBadge";
import { hasLateDebt, lateDebtSentence, riskSituationText } from "./consultantClientsView.js";
import { clientReportTabFor } from "./consultantReportTabs.js";

/** Abre o relatório; cliente com parcela atrasada abre direto na aba Dívidas. */
function openReport(onOpenClient, client) {
  const tab = clientReportTabFor(client);
  if (tab) onOpenClient?.(client.organization_id, tab);
  else onOpenClient?.(client.organization_id);
}

/**
 * O anel mostra o `health` CANÔNICO do cliente, não `100 - risk_score`.
 *
 * Antes, esta lista derivava uma "saúde" do `risk_score` e a desenhava no mesmo
 * `HealthRing` da Carteira. Para a Mariana isso pintava `100 - 50 = 50` aqui e
 * `20` lá — duas escalas invertidas (`health`: maior=melhor; `risk_score`:
 * maior=pior) no mesmo componente visual, sem nada que avisasse o consultor.
 *
 * Saúde e risco são ortogonais: quem entra nesta lista é decidido pelo
 * `risk_score` (gatilho por regras), e o `main_situation` diz o porquê. O anel só
 * responde "como esse cliente está".
 */
function AttentionItem({ client, health, onOpenClient, onEvaluate, evaluateLocked }) {
  const canEvaluate = typeof onEvaluate === "function" && !evaluateLocked;
  // O código técnico (`debt_late:` / `debt_incomplete:`) nunca vai para a tela.
  const riskText = riskSituationText(client);
  const lateSentence = lateDebtSentence(client);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 16px", borderBottom: `1px solid ${T.border}` }}>
      <HealthRing health={health} size={42} stroke={4} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{ ...G, fontSize: 13.5, fontWeight: 700, color: T.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", cursor: "pointer" }}
          onClick={() => openReport(onOpenClient, client)}
        >
          {client.client_name}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginTop: 3 }}>
          {client.uncertain ? (
            <>
              <UncertainBadge />
              <span style={{ ...G, fontSize: 11, color: T.inkLight }}>{UNCERTAIN_HINT}</span>
            </>
          ) : (
            <>
              {hasLateDebt(client) && <LateDebtBadge />}
              {riskText && (
                <span style={{ ...G, fontSize: 11, color: T.red, background: T.redLight, borderRadius: 99, padding: "2px 8px", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <Icon name="alert" size={10} color={T.red} />{riskText}
                </span>
              )}
              {lateSentence && <span style={{ ...G, fontSize: 11, color: T.inkMid }}>{lateSentence}</span>}
            </>
          )}
          {client.current_balance != null && client.current_balance < 0 && (
            <span style={{ ...G, fontSize: 11, color: T.inkLight }}>{fmtSgn(client.current_balance, client.currency ?? null)}</span>
          )}
        </div>
      </div>
      <div style={{ display: "flex", gap: 7, flexShrink: 0 }}>
        {/* "Avaliar com IA" ativo desde a entrega A1 do Consultor IA. */}
        <button
          type="button"
          onClick={canEvaluate ? () => onEvaluate(client) : undefined}
          disabled={!canEvaluate}
          title={evaluateLocked ? "Avaliar com IA — disponível no plano Pro" : canEvaluate ? "Avaliar com IA" : "Avaliar com IA (em breve)"}
          style={{ ...G, display: "inline-flex", alignItems: "center", gap: 5, background: T.purpleLight, color: T.purple, border: "none", borderRadius: 8, padding: "7px 11px", fontSize: 11.5, fontWeight: 700, cursor: canEvaluate ? "pointer" : "default", opacity: canEvaluate ? 1 : 0.6 }}
        >
          <Icon name="sparkles" size={12} color={T.purple} /> Avaliar
        </button>
        <button
          type="button"
          onClick={() => openReport(onOpenClient, client)}
          title="Abrir relatório"
          style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8, padding: "7px 9px", cursor: "pointer", display: "flex" }}
        >
          <Icon name="arrow-right" size={13} color={T.inkMid} />
        </button>
      </div>
    </div>
  );
}

function AttentionMessage({ tone, title, text }) {
  return (
    <div style={{ padding: "32px 24px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
      <div style={{ width: 46, height: 46, borderRadius: 14, background: tone.bg, color: tone.color, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 13, ...G, fontSize: 22 }}>
        {tone.glyph}
      </div>
      <div style={{ ...G, fontSize: 15, fontWeight: 800, color: T.ink, marginBottom: 6 }}>{title}</div>
      <div style={{ ...G, fontSize: 12.5, color: T.inkLight, lineHeight: 1.6, maxWidth: 340 }}>{text}</div>
    </div>
  );
}

/**
 * "Precisam de atenção" do Painel da base (RF.5, fiel ao `attentionCard` da
 * referência): por cliente, `HealthRing` + nome + situação (pílula) + ações
 * (Avaliar com IA; Abrir → relatório). Rodapé "Ver todos os
 * clientes". Mantém os quatro estados explícitos (A1.3), nesta prioridade:
 *   - **lista** quando há clientes em risco;
 *   - **tudo sob controle** quando carregou com sucesso e veio vazio (`loadedOk`);
 *   - **erro** quando falhou e nunca houve sucesso;
 *   - **carregando** no primeiro fetch.
 * Presentational — dados via props.
 */
export function ConsultantAttentionList({
  clients = [],
  // `org_id -> health` canônico, vindo da carteira (`useConsultantClients`), que o
  // Painel já carrega. `undefined`/`null` => anel "—", nunca um número derivado.
  healthByOrg = {},
  total = 0,
  base = 0,
  loadedOk,
  error,
  onOpenClient,
  onViewAll,
  onEvaluate,
  evaluateLocked = false,
}) {
  const hasClients = clients.length > 0;
  const state = hasClients ? "list" : loadedOk ? "clear" : error ? "error" : "loading";

  // Os incertos entram no total; a contagem deles aparece à parte (sobre os itens carregados), nunca como alarme.
  const uncertainCount = clients.filter((c) => c.uncertain).length;
  const uncertainText = uncertainCount > 0 ? ` · ${uncertainCount} ${uncertainCount === 1 ? "incerto" : "incertos"}` : "";

  const PILLS = {
    list: <Badge color={T.red} bg={T.redLight}>{`${total}${base ? ` de ${base}` : ""}`}</Badge>,
    clear: <Badge color={T.green} bg={T.greenLight}>0 alertas</Badge>,
    error: <Badge color={T.inkLight} bg={T.grayLight}>indisponível</Badge>,
    loading: <Badge color={T.inkLight} bg={T.grayLight}>…</Badge>,
  };
  const SUBTITLES = {
    // Não citar "pontuação de risco": ela não está na tela. O anel mostra SAÚDE
    // (menor = pior) e a ordenação é por gravidade do alerta (`risk_score` desc).
    // A frase antiga lia como contradição — "maior pontuação" com o menor número no topo.
    list: `Ordenados pela gravidade do alerta${uncertainText}`,
    clear: "Base monitorada em tempo real",
    error: "Não foi possível carregar os alertas",
    loading: "Carregando alertas…",
  };

  return (
    <Card style={{ padding: 0 }}>
      <div style={{ padding: "15px 16px 12px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ ...G, fontSize: 14, fontWeight: 800, color: T.ink }}>Precisam de atenção</div>
          <div style={{ ...G, fontSize: 11, color: T.inkLight, marginTop: 2 }}>{SUBTITLES[state]}</div>
        </div>
        {PILLS[state]}
      </div>
      <div style={{ height: 1, background: T.border }} />
      {state === "list" &&
        clients.map((client) => (
          <AttentionItem
            key={client.organization_id}
            client={client}
            health={healthByOrg[client.organization_id] ?? null}
            onOpenClient={onOpenClient}
            onEvaluate={onEvaluate}
            evaluateLocked={evaluateLocked}
          />
        ))}
      {state === "clear" && (
        <AttentionMessage
          tone={{ color: T.green, bg: T.greenLight, glyph: "✓" }}
          title="Tudo sob controle"
          text="Nenhum cliente em risco no momento. Toda a base está com saúde financeira saudável."
        />
      )}
      {state === "error" && (
        <AttentionMessage
          tone={{ color: T.red, bg: T.redLight, glyph: "!" }}
          title="Não foi possível carregar"
          text="Houve um erro ao buscar os clientes em risco. Tente atualizar em instantes."
        />
      )}
      {state === "loading" && (
        <AttentionMessage
          tone={{ color: T.inkLight, bg: T.grayLight, glyph: "…" }}
          title="Carregando…"
          text="Buscando os clientes que precisam de atenção."
        />
      )}
      {state === "list" && (
        <button
          type="button"
          onClick={onViewAll}
          style={{ ...G, width: "100%", background: "transparent", border: "none", borderTop: `1px solid ${T.border}`, padding: "12px", fontSize: 12.5, fontWeight: 700, color: T.inkMid, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
        >
          Ver todos os clientes <Icon name="arrow-right" size={13} color={T.inkMid} />
        </button>
      )}
    </Card>
  );
}
