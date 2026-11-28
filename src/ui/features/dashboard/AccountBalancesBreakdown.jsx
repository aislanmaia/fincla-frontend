import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { T } from "../../tokens";
import { G, MONEY } from "../../typography";
import { useAccountsData } from "../accounts/useAccountsData.js";
import { accountMeta, consolidationReceipt, formatMoney } from "../accounts/accountMeta.js";
import { accountsFreshnessLabel } from "../accounts/accountsFreshness.js";
import { BottomSheet } from "../../components/BottomSheet.jsx";

/**
 * "Saldo em conta" da Visão Geral → saldo POR CONTA.
 *
 * O texto das contas vira o controle: no desktop abre a lista no card; no celular,
 * num sheet de baixo. Os dados são os de Minhas Contas (`useAccountsData`: chave por
 * organização, mantém os valores na releitura, `refreshFailed`, metadados das contas).
 * Buscados em segundo plano ao carregar a Visão Geral (um GET), para o rótulo já
 * nascer com a contagem certa; uma transação gravada só relê com o painel aberto
 * (ou na próxima abertura).
 *
 * Todos os componentes ficam no nível do módulo: definidos dentro de outro, seriam
 * remontados a cada render (perde foco, reinicia animação).
 */


/** Soma em centavos inteiros por moeda — o "por moeda" quando não há consolidação. */
function totalsByCurrency(accounts) {
  const cents = new Map();
  for (const a of accounts) {
    if (typeof a.balance !== "number") continue;
    const code = a.currency || "BRL";
    cents.set(code, (cents.get(code) ?? 0) + Math.round(a.balance * 100));
  }
  return [...cents.entries()].sort(([x], [y]) => x.localeCompare(y)).map(([currency, c]) => ({ currency, amount: c / 100 }));
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * Rótulo do controle, sempre a partir da lista POR CONTA: "em N contas", com N =
 * contas que entram no total (decisão do Owner: as de fora são explicadas dentro do
 * painel, não no card). O resumo só sabe o total de contas da organização (inclui as
 * fora do total), então antes da lista chegar o rótulo não afirma número: "ver contas".
 */
export function accountsControlLabel(accounts) {
  if (Array.isArray(accounts) && accounts.length > 0) {
    const included = accounts.filter((a) => a.include_in_total).length;
    return `em ${plural(included, "conta", "contas")}`;
  }
  return "ver contas";
}

function AccountRow({ account, muted }) {
  const meta = accountMeta(account.type);
  return (
    <li data-testid="account-balance-row" style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 0" }}>
      <span aria-hidden style={{ width: 30, height: 30, flex: "0 0 30px", borderRadius: 9, display: "grid", placeItems: "center", fontSize: 15, background: meta.tint, opacity: muted ? 0.6 : 1 }}>
        {account.icon_key || meta.emoji}
      </span>
      <span style={{ ...G, flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, color: muted ? T.inkLight : T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {account.name}
      </span>
      <span style={{ ...MONEY, fontSize: 13, fontWeight: 700, color: muted ? T.inkLight : (account.balance < 0 ? T.red : T.ink) }}>
        {/* Na moeda DA CONTA: uma conta em dólar não vira "R$". */}
        {formatMoney(account.balance, account.currency) ?? "—"}
      </span>
    </li>
  );
}

/** Lista por conta + total (ou total por moeda) + recibo da conversão. `data` = `useAccountsData`. */
export function AccountBalancesList({ data }) {
  if (!data.hasLoaded) {
    return <div style={{ ...G, fontSize: 12.5, color: T.inkLight, padding: "6px 0" }}>Carregando contas…</div>;
  }
  if (data.error && !data.refreshFailed && (data.accounts || []).length === 0) {
    return <div style={{ ...G, fontSize: 12.5, color: T.red, padding: "6px 0" }}>Não foi possível carregar os saldos por conta.</div>;
  }
  const accounts = data.accounts || [];
  const included = accounts.filter((a) => a.include_in_total);
  const excluded = accounts.filter((a) => !a.include_in_total);
  const base = data.consolidation?.target_currency;
  const currencies = new Set(included.map((a) => a.currency).filter(Boolean));
  const consolidated = typeof data.total === "number" && !data.consolidation?.unavailable;
  const multiCurrency = currencies.size > 1 || (base && [...currencies].some((c) => c !== base));
  const receipt = multiCurrency ? consolidationReceipt(data.consolidation) : null;
  const freshness = accountsFreshnessLabel(data, true);
  return (
    <div data-testid="account-balances-list" style={{ ...G }}>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {included.map((a) => <AccountRow key={a.account_id ?? a.id} account={a} />)}
      </ul>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, borderTop: `1px solid ${T.border}`, paddingTop: 9, marginTop: 2 }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: T.inkMid, textTransform: "uppercase", letterSpacing: "0.06em" }}>Total</span>
        {consolidated ? (
          <span data-testid="account-balances-total" style={{ ...MONEY, fontSize: 14, fontWeight: 800, color: T.ink }}>
            {formatMoney(data.total, base) ?? "—"}
          </span>
        ) : (
          // Sem cotação: o total por moeda — nunca um "R$ 0,00" que afirmaria que a
          // pessoa não tem dinheiro, quando quem não conseguiu somar fomos nós.
          <span data-testid="account-balances-by-currency" style={{ ...MONEY, fontSize: 13, fontWeight: 700, color: T.ink, textAlign: "right" }}>
            {totalsByCurrency(included).map((t) => formatMoney(t.amount, t.currency)).join(" + ") || "—"}
          </span>
        )}
      </div>
      {!consolidated ? (
        <div style={{ fontSize: 11.5, color: T.amber, marginTop: 6, lineHeight: 1.45 }}>
          Não deu para somar as moedas agora — os saldos por conta acima estão certos.
        </div>
      ) : receipt ? (
        <div data-testid="account-balances-receipt" style={{ fontSize: 11.5, color: T.inkGhost, marginTop: 6, lineHeight: 1.45 }}>{receipt}</div>
      ) : null}
      {excluded.length > 0 ? (
        <div data-testid="account-balances-excluded" style={{ marginTop: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: T.inkGhost, textTransform: "uppercase", letterSpacing: "0.06em" }}>
            Não entram no saldo disponível
          </div>
          <div style={{ fontSize: 11.5, color: T.inkLight, marginTop: 3, lineHeight: 1.45 }}>
            Investimentos e contas que você marcou para não somar. Mude em Minhas Contas.
          </div>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {excluded.map((a) => <AccountRow key={a.account_id ?? a.id} account={a} muted />)}
          </ul>
        </div>
      ) : null}
      {freshness && freshness !== "atualizado agora" ? (
        <div data-testid="account-balances-freshness" style={{ fontSize: 11, color: data.refreshFailed ? T.amber : T.inkGhost, marginTop: 8 }}>
          {freshness}
        </div>
      ) : null}
    </div>
  );
}

/** O sheet de baixo do celular para o saldo por conta (componente compartilhado). */
export function AccountBalancesSheet({ onClose, children }) {
  return (
    <BottomSheet title="Saldo por conta" closeLabel="Fechar saldo por conta" testIdPrefix="account-balances" onClose={onClose}>
      {children}
    </BottomSheet>
  );
}

/**
 * A linha "dinheiro disponível hoje · em N contas" do card, com as contas como
 * controle. `accountCount` é o total do resumo (rótulo antes da primeira leitura).
 * `inlineContainer`: no desktop, onde a lista expande (abaixo da linha do card, para
 * não empurrar o "Resultado do período"); sem ele, logo abaixo do texto.
 */
export function AccountBalancesNote({ prefix, accountCount, isMobile = false, organizationId, refreshKey = 0, as = "div", inlineContainer = null }) {
  const [open, setOpen] = useState(false);
  // O token de transação só chega ao hook enquanto o painel está aberto; fechado, a
  // releitura espera a próxima abertura.
  const [refreshKeySeen, setRefreshKeySeen] = useState(refreshKey);
  useEffect(() => {
    if (open) setRefreshKeySeen(refreshKey);
  }, [open, refreshKey]);
  useEffect(() => {
    setOpen(false);
  }, [organizationId]);
  // Pré-busca: o rótulo precisa da contagem POR CONTA desde o primeiro render.
  // `useAccountsData` chaveia por organização, então trocar de org recomeça do zero.
  const enabled = !!organizationId;
  const data = useAccountsData({ organizationId, enabled, refreshKey: refreshKeySeen });
  const hasAccounts = (accountCount ?? 0) > 0 || (data.accounts || []).length > 0;
  const toggle = () => setOpen((v) => !v);
  const Wrapper = as;
  const label = accountsControlLabel(data.hasLoaded ? data.accounts : null);
  if (!hasAccounts) return <Wrapper style={{ ...G, fontSize: 12, color: T.inkMid }}>{prefix}</Wrapper>;
  const panel = (
    <div data-testid="account-balances-inline" style={{ marginTop: 8, padding: "6px 12px 10px", border: `1px solid ${T.border}`, borderRadius: 12, background: T.surface, maxWidth: 420 }}>
      <AccountBalancesList data={data} />
    </div>
  );
  return (
    <>
      <Wrapper style={{ ...G, fontSize: 12, color: T.inkMid }}>
        {prefix}
        <button
          type="button"
          onClick={toggle}
          aria-expanded={isMobile ? undefined : open}
          aria-haspopup={isMobile ? "dialog" : undefined}
          style={{ ...G, fontSize: 12, color: T.inkMid, background: "none", border: "none", padding: 0, cursor: "pointer", textDecoration: "underline", textDecorationStyle: "dotted", textUnderlineOffset: 3 }}
        >
          {label}
        </button>
      </Wrapper>
      {!isMobile && open ? (inlineContainer ? createPortal(panel, inlineContainer) : panel) : null}
      {/* Camada guardada pelo estado ABERTO; a saída anima dentro do sheet e o
          desmontar vem por timer. */}
      {isMobile && open ? (
        <AccountBalancesSheet onClose={() => setOpen(false)}>
          <AccountBalancesList data={data} />
        </AccountBalancesSheet>
      ) : null}
    </>
  );
}
