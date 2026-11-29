import React, { useState } from "react";
import { SkelBlock, SkelPhase, SkelText } from "../../components/Skeleton.jsx";
import { SPACE, T } from "../../tokens";
import { TYPE } from "../../typography";
import { G, MONEY } from "../../typography";
import { canMarkPaid, describeEntry, invoiceNavOpts, money, totalText } from "./invoicesView.js";
import { readShape } from "./dashboardShape.js";
import { useSectionHeight } from "./useSectionHeight.jsx";
import { useSkeletonGate } from "./useSkeletonGate.js";

const CHIP_TONES = {
  neutral: { bg: T.grayLight, fg: T.inkMid },
  amber: { bg: T.amberLight, fg: "#92400E" },
  red: { bg: T.redLight, fg: T.redDeep },
  green: { bg: T.greenLight, fg: T.greenDeep },
};
const DESKTOP_MAX = 3;

function Tab({ entry, selected, onPick, mobile }) {
  // Computador: as medidas da prancha de tela inteira (ESCALA E18): 52 de altura, rótulo 11 e valor 13; o selecionado troca 1 px de padding por 1 de borda.
  const pad = mobile ? (selected ? "5px 13px" : "6px 14px") : selected ? "7px 9px" : "8px 10px";
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onPick}
      style={{
        ...G, flex: mobile ? "none" : undefined, display: "flex", flexDirection: "column", alignItems: "flex-start",
        justifyContent: mobile ? "center" : undefined, gap: mobile ? 1 : SPACE[2], minHeight: mobile ? 48 : 52, padding: pad,
        border: selected ? `2px solid ${T.ink}` : `1px solid ${T.border}`, borderRadius: 12,
        background: selected ? T.bg : T.surface, color: T.ink, cursor: "pointer", textAlign: "left",
        whiteSpace: mobile ? "nowrap" : undefined, minWidth: 0,
      }}
    >
      {/* tokens-ok: rótulo do chip no computador, medida da prancha de tela inteira (ESCALA E18: 11, ícone a 5) */}
      <span style={{ display: "flex", alignItems: "center", gap: mobile ? 6 : 5, fontSize: mobile ? 12 : 11, fontWeight: selected || !mobile ? 600 : 500, color: selected ? T.ink : T.inkMid, maxWidth: "100%" }}>
        <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: entry.color, flexShrink: 0 }} />
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{entry.name}</span>
      </span>
      <span style={{ ...MONEY, ...(mobile ? { fontSize: 14, fontWeight: 600, lineHeight: 1.2 } : { fontSize: TYPE.chipValue.fontSize, fontWeight: TYPE.chipValue.fontWeight }), whiteSpace: "nowrap" }}>{money(entry.amount, entry.currency)}</span>
    </button>
  );
}

/**
 * O que se vê de UMA fatura: status, vencimento, % do limite e limite livre, e as ações. Usado pelo card
 * e pelo detalhe do aviso "Fatura do X vence…" na gaveta. `showAmount` põe o valor em destaque (a gaveta
 * não tem as abas do card); `bare` tira a linha e o respiro de cima.
 */
export function InvoiceDetail({ entry, today, mobile = false, invoices, onNav, showAmount = false, bare = false }) {
  const { chip, status, dueLabel } = describeEntry(entry, today);
  const tone = CHIP_TONES[chip.tone];
  const paid = entry.status === "paid";
  const busy = invoices.busyId === entry.cardId;
  const pct = Number.isFinite(entry.usagePercent) ? Math.max(0, Math.min(100, entry.usagePercent)) : null;
  const limitText = !entry.hasLimit
    ? "Limite não cadastrado"
    : pct == null
      ? "— do limite"
      : `${Math.round(entry.usagePercent)}% do limite${mobile ? "" : ` · ${money(entry.availableLimit, entry.currency)} livres`}`;
  const chipEl = (
    <span style={{ ...G, padding: "3px 8px", borderRadius: 999, background: tone.bg, color: tone.fg, fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" }}>{chip.text}</span>
  );
  // A trilha existe mesmo sem limite (sem preenchimento): o card não muda de altura ao trocar de cartão.
  const bar = (
    <div style={{ height: 6, borderRadius: 999, background: T.grayLight }}>
      {pct == null ? null : <div style={{ width: `${pct}%`, height: 6, borderRadius: 999, background: entry.color }} />}
    </div>
  );
  const action = paid ? (
    <button type="button" disabled={busy} onClick={async () => { if (await invoices.undoPaid(entry)) invoices.onPaidChanged?.(); }} style={{ ...G, height: 40, padding: "0 14px", borderRadius: 10, border: `1px solid ${T.border}`, background: T.surface, color: T.ink, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
      Desfazer pagamento
    </button>
  ) : canMarkPaid(entry) ? (
    <button
      type="button" disabled={busy}
      onClick={async () => { if (await invoices.markPaid(entry)) invoices.onPaidChanged?.(); }}
      style={{ ...G, height: 40, padding: "0 14px", border: 0, borderRadius: 10, background: T.ink, color: "#fff", fontSize: 13, fontWeight: 600, cursor: busy ? "default" : "pointer", opacity: busy ? 0.6 : 1 }}
    >
      Marcar como paga
    </button>
  ) : null;
  const link = (
    <button type="button" onClick={() => onNav("cards", invoiceNavOpts(entry))} style={{ ...G, background: "none", border: 0, padding: 0, fontSize: 13, fontWeight: 600, color: T.blue, cursor: "pointer" }}>
      Ver fatura
    </button>
  );
  const error = invoices.actionError ? (
    <div role="alert" style={{ ...G, fontSize: 12, color: T.red }}>{invoices.actionError}</div>
  ) : null;

  if (mobile) {
    return (
      <div data-testid="invoice-detail" style={{ display: "flex", flexDirection: "column", gap: 10, padding: "0 16px" }}>
        <div style={{ ...G, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 13, color: T.inkLight }}>
          <span>{status} · {dueLabel}</span>{chipEl}
        </div>
        {bar}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, minHeight: 40 }}>
          <span style={{ ...G, fontSize: 12, color: T.inkGhost }}>{limitText}</span>
          <span style={{ display: "flex", gap: SPACE[12], alignItems: "center" }}>{action}{link}</span>
        </div>
        {error}
      </div>
    );
  }
  return (
    <div data-testid="invoice-detail" style={{ display: "flex", flexDirection: "column", gap: 12, ...(bare ? {} : { paddingTop: 14, borderTop: `1px solid ${T.grayLight}` }) }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <span style={{ ...G, fontSize: 14, fontWeight: 600 }}>{entry.name}</span>{chipEl}
      </div>
      {showAmount ? <div data-testid="invoice-amount" style={{ ...MONEY, fontSize: 20, fontWeight: 700, color: T.ink }}>{money(entry.amount, entry.currency)}</div> : null}
      <div style={{ ...G, display: "flex", justifyContent: "space-between", fontSize: 13, color: T.inkLight }}>
        <span>{status}</span><span>{dueLabel}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {bar}
        <div style={{ ...G, fontSize: 12, color: T.inkGhost }}>{limitText}</div>
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "center", minHeight: 40 }}>{action}{link}</div>
      {error}
    </div>
  );
}

/**
 * Card "Faturas dos cartões" (#374), autocontido: lê `vm.invoices` (`useInvoicesOverview`),
 * `vm.isMobile`, `vm.onNav`, `vm.todayYmd`. Some quando nenhum cartão tem fatura a pagar.
 * Marcar como paga mexe no saldo das contas: `vm.onInvoicePaidChanged` recarrega o resto da tela.
 */
export function InvoicesCard({ vm }) {
  const { invoices, isMobile, onNav, todayYmd, onInvoicePaidChanged } = vm;
  const [selectedId, setSelectedId] = useState(null);
  const entries = invoices?.entries ?? [];
  // Carregando (o espaço já foi reservado pela página porque na última visita havia faturas): esqueleto com a
  // mesma moldura, o mesmo título e a altura guardada; em erro ou sem faturas o card não existe.
  const expectsInvoices = readShape(vm.shapeOrgId ?? vm.organizationId).invoiceRows > 0;
  const loading = invoices?.status === "loading" && expectsInvoices;
  const phase = useSkeletonGate(loading, "invoices");
  const skeleton = loading || phase === "blank" || phase === "skeleton";
  const { sentinel, minHeight } = useSectionHeight(vm.shapeOrgId ?? vm.organizationId, `invoices${isMobile ? "-m" : ""}`, { skeleton, hidden: phase === "blank", morph: false });
  if (skeleton) {
    return (
      <SkelPhase.Provider value={phase}>
        <section
          aria-busy="true"
          data-testid="invoices-card-skeleton"
          style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 16, display: "flex", flexDirection: "column", gap: isMobile ? 12 : 16, padding: isMobile ? "14px 0 16px" : "20px 22px", minWidth: 0, minHeight }}
        >
          {sentinel}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: isMobile ? "0 16px" : 0, gap: 8 }}>
            <h2 style={{ ...G, margin: 0, fontSize: isMobile ? 15 : 16, fontWeight: 600, color: T.ink }}>Faturas dos cartões</h2>
            <span style={{ ...MONEY, fontSize: isMobile ? 12 : 13 }}><SkelText sample="0.000,00 no total" /></span>
          </div>
          <div style={{ padding: isMobile ? "0 16px" : 0 }}><SkelBlock height={isMobile ? 48 : 52} radius={12} /></div>
          <div style={{ padding: isMobile ? "0 16px" : 0 }}><SkelBlock height={isMobile ? 120 : 140} radius={12} /></div>
        </section>
      </SkelPhase.Provider>
    );
  }
  if (!invoices || invoices.status !== "ready" || entries.length === 0) return null;

  const selected = entries.find((e) => e.cardId === selectedId) ?? entries[0];
  const today = todayYmd ?? "";
  const total = totalText(entries);
  const visible = isMobile ? entries : entries.slice(0, DESKTOP_MAX);
  const hidden = isMobile ? 0 : entries.length - visible.length;
  const onPaidChanged = onInvoicePaidChanged ?? (() => { vm.refetch?.(); vm.reloadAccounts?.(); });
  const inv = { ...invoices, onPaidChanged };
  const pick = (e) => () => setSelectedId(e.cardId);

  return (
    <section
      aria-labelledby="invoices-card-title"
      data-testid="invoices-card"
      className={phase === "enter" ? "fincla-data-in" : undefined}
      style={{
        background: T.surface, border: `1px solid ${T.border}`, borderRadius: 16, display: "flex", flexDirection: "column",
        gap: isMobile ? 12 : 16, padding: isMobile ? "14px 0 16px" : "20px 22px", minWidth: 0,
      }}
    >
      {sentinel}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: isMobile ? "0 16px" : 0, gap: 8 }}>
        <h2 id="invoices-card-title" style={{ ...G, margin: 0, fontSize: isMobile ? 15 : 16, fontWeight: 600, color: T.ink }}>Faturas dos cartões</h2>
        <span style={{ ...MONEY, fontSize: isMobile ? 12 : 13, color: T.inkLight }}>{isMobile ? total : `${total} no total`}</span>
      </div>
      {isMobile ? (
        <div role="tablist" aria-label="Cartões" className="invoices-chips" style={{ display: "flex", gap: 8, overflowX: "auto", padding: "0 16px", scrollbarWidth: "none" }}>
          {visible.map((e) => <Tab key={e.cardId} entry={e} mobile selected={e.cardId === selected.cardId} onPick={pick(e)} />)}
        </div>
      ) : (
        <div role="tablist" aria-label="Cartões" style={{ display: "grid", gridTemplateColumns: `repeat(${DESKTOP_MAX}, minmax(0, 1fr))${hidden ? " 44px" : ""}`, gap: 6 }}>
          {visible.map((e) => <Tab key={e.cardId} entry={e} selected={e.cardId === selected.cardId} onPick={pick(e)} />)}
          {hidden > 0 ? (
            <a
              href="/cards" role="link" aria-label="Ver os outros cartões"
              onClick={(ev) => { ev.preventDefault(); onNav("cards"); }}
              style={{ ...G, display: "flex", alignItems: "center", justifyContent: "center", minHeight: 52, border: `1px dashed ${T.borderHov}`, borderRadius: 12, fontSize: 13, fontWeight: 600, color: T.inkMid, textDecoration: "none" }}
            >
              +{hidden}
            </a>
          ) : null}
        </div>
      )}
      <InvoiceDetail entry={selected} today={today} mobile={isMobile} invoices={inv} onNav={onNav} />
    </section>
  );
}
