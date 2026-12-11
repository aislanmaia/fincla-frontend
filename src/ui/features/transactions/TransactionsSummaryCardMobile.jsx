import React, { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

import { CARD_PAD, RADIUS, SPACE, T } from "../../tokens";
import { G, MONEY_SIZES, NUM, TYPE } from "../../typography";

/**
 * Cartão de resumo do celular, opção A (SPEC-telas B7, TX23–TX27, R-TX9, R-TX10): “Resultado de dezembro” grande,
 * Receitas e Despesas embaixo; com abatimento de dívida e/ou empréstimo recebido no mês, uma linha de cada abaixo de um fio.
 * Aparece em TODO mês (TX26), também sem dívida. Rolada a lista, vira a linha fixa de TX25 (rótulo curto + valor + ⌄ de 44).
 *
 * Valor que ainda não existe (`unknown`: sem conversão, nunca carregou, filtro bloqueado) é “—” em todos, nunca R$ 0,00.
 * P21: nenhuma frase negativa (“não é gasto”, “não é receita”) aqui.
 */

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const ymdParts = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? ""));
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null;
};

/**
 * R-TX10: “Resultado de dezembro”; recolhido “Resultado de dez”; intervalo que não é um mês inteiro → “Resultado do período”.
 * `dateStart`/`dateEnd` em YYYY-MM-DD, como o filtro de período da página.
 */
export function resultLabel(dateStart, dateEnd, { short = false } = {}) {
  const a = ymdParts(dateStart);
  const b = ymdParts(dateEnd);
  if (a && b && a.y === b.y && a.m === b.m && a.d === 1 && b.d === new Date(a.y, a.m, 0).getDate()) {
    return `Resultado de ${(short ? MONTHS_SHORT : MONTHS)[a.m - 1]}`;
  }
  return "Resultado do período";
}

/**
 * Recolhe o cartão quando ele sai da tela por cima (a lista rolou). Sem `IntersectionObserver` (jsdom, navegador antigo)
 * fica sempre aberto. `ref` vai no elemento do cartão aberto.
 */
export function useCardCollapsed(ref) {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(([entry]) => {
      setCollapsed(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return [collapsed, setCollapsed];
}

const signed = (v, fmt) => `${v >= 0 ? "+" : "−"}${fmt(Math.abs(v))}`;
const toneOf = (v) => (v > 0 ? T.green : v < 0 ? T.red : T.ink);
const ABSENT = "—";

/** Linha de movimentação de dívida (TX24/TX27): rótulo `TYPE.link` à esquerda, valor `MONEY_SIZES.kpiMobile` `T.inkMid`. */
function MovementLine({ spec, label, value }) {
  return (
    <div data-spec={spec} style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: SPACE[10],
      borderTop: `1px solid ${T.border}`, paddingTop: SPACE[10], marginTop: SPACE[10] }}>
      <span style={{ ...G, ...TYPE.link, color: T.ink }}>{label}</span>
      <span style={{ ...MONEY_SIZES.kpiMobile, color: T.inkMid, whiteSpace: "nowrap" }}>{value}</span>
    </div>
  );
}

/** Altura da linha fixa recolhida (TX25): o alvo de toque de 44 do ⌄ mais a borda de baixo. */
export const COLLAPSED_BAR_PX = SPACE[28] + SPACE[16] + 1;


/**
 * @param {object} p
 * @param {number} p.resultado  Receitas − Despesas (não inclui abatimento nem empréstimo, R-TX4).
 * @param {number} p.receita
 * @param {number} p.despesa    Despesa líquida, positiva.
 * @param {number|null} [p.debtPaydown]  `debt_movements.paydown` (R-TX2): linha só com `≠ null`.
 * @param {number|null} [p.received]     `debt_movements.received` (R-TX12): linha só com `≠ null`.
 * @param {string} p.dateStart / p.dateEnd  Período (YYYY-MM-DD) para o rótulo.
 * @param {boolean} [p.unknown]
 * @param {(v:number)=>string} p.fmt  Formatador da página (valor absoluto, com a moeda do resumo).
 * @param {number} [p.pageGap]  O `gap` da coluna onde o cartão mora (o invólucro da linha fixa devolve esse espaço).
 * @param {boolean} [p.collapsed] / [p.onCollapsedChange]  Controlado pela página (ver `useCardCollapsed`).
 * @param {{current: HTMLElement|null}} [p.cardRef]  Ref do cartão aberto, a mesma que alimenta `useCardCollapsed`.
 */
export function TransactionsSummaryCardMobile({
  resultado, receita, despesa, debtPaydown = null, received = null, showDebtPaydown = undefined, showReceived = undefined,
  dateStart, dateEnd, unknown = false, fmt, pageGap = 0,
  collapsed = false, onCollapsedChange, cardRef,
}) {
  const innerRef = useRef(null);
  const ref = cardRef ?? innerRef;
  const text = (v) => (unknown || v == null ? ABSENT : signed(v, fmt));
  const colorOf = (v) => (unknown || v == null ? T.inkLight : toneOf(v));

  /* Recolhido: a linha fixa (TX25) gruda no topo e o cartão inteiro continua montado, rolado para fora — é ele o
     sentinela de `useCardCollapsed` e o destino do toque no ⌄ (a rolagem o traz de volta e o recolhimento se desfaz). */
  const reveal = () => {
    if (ref.current?.scrollIntoView) ref.current.scrollIntoView({ block: "start" });
    else onCollapsedChange?.(false);
  };
  /* A linha fixa mora num invólucro de ALTURA ZERO que gruda no topo: ela se desenha por cima da lista sem entrar no
     fluxo. Se entrasse, empurraria o cartão inteiro para baixo, ele voltaria à tela e o recolhimento se desfaria sozinho. */
  const bar = collapsed ? (
    <div style={{ position: "sticky", top: 0, zIndex: 4 /* acima do cabeçalho da lista (3): se os dois colarem no mesmo topo, a linha fixa fica por cima */, height: 0, marginBottom: -pageGap /* o invólucro é um item a mais na coluna da página: o `gap` dele é devolvido, e recolher não soma altura */ /* tokens-ok: invólucro sem altura, a linha fixa não ocupa o fluxo */ }}>
      <div data-spec="TX25" style={{ position: "absolute", left: 0, right: 0, display: "flex", alignItems: "center", justifyContent: "space-between",
        gap: SPACE[10], boxSizing: "border-box", height: COLLAPSED_BAR_PX, background: T.surface, borderBottom: `1px solid ${T.border}`, padding: `0 ${SPACE[16]}px` }}>
        <span style={{ ...G, ...TYPE.kpiLabelMobile, color: T.inkLight }}>{resultLabel(dateStart, dateEnd, { short: true })}</span>
        <span style={{ display: "flex", alignItems: "center", gap: SPACE[8] }}>
          <span style={{ ...MONEY_SIZES.kpiMobile, color: colorOf(resultado), whiteSpace: "nowrap" }}>{text(resultado)}</span>
          <button type="button" aria-label="Ver o resumo inteiro" aria-expanded={false} onClick={reveal}
            style={{ width: SPACE[28] + SPACE[16], height: SPACE[28] + SPACE[16], display: "flex", alignItems: "center", justifyContent: "center",
              background: "none", border: "none", cursor: "pointer", color: T.inkMid }}>
            <ChevronDown size={16} />
          </button>
        </span>
      </div>
    </div>
  ) : null;

  const card = (
    <div ref={ref} data-spec="TX23" aria-hidden={collapsed || undefined} style={{ ...G, ...NUM, background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, padding: CARD_PAD.mobile }}>
      <div style={{ ...TYPE.kpiLabelMobile, color: T.inkLight }}>{resultLabel(dateStart, dateEnd)}</div>
      <div data-spec="TX23-result" style={{ ...MONEY_SIZES.metric, color: colorOf(resultado) }}>{text(resultado)}</div>
      {/* Se não couberem lado a lado, a linha quebra ENTRE os dois pares, nunca dentro de um valor. */}
      <div style={{ display: "flex", flexWrap: "wrap", columnGap: SPACE[16], rowGap: SPACE[4], marginTop: SPACE[8] }}>
        <span style={{ whiteSpace: "nowrap" }}>
          <span style={{ ...TYPE.support, color: T.inkLight }}>Receitas </span>
          <span style={{ ...TYPE.link, color: colorOf(receita) }}>{text(receita)}</span>
        </span>
        <span style={{ whiteSpace: "nowrap" }}>
          <span style={{ ...TYPE.support, color: T.inkLight }}>Despesas </span>
          <span style={{ ...TYPE.link, color: unknown || despesa == null ? T.inkLight : despesa > 0 ? T.red : despesa < 0 ? T.green : T.ink }}>
            {unknown || despesa == null ? ABSENT : `${despesa >= 0 ? "−" : "+"}${fmt(Math.abs(despesa))}`}
          </span>
        </span>
      </div>
      {/* Total ausente com a linha existindo (`*_by_currency` sem total): “—”, nunca R$ 0,00 e nunca some (R-TX2/R-TX12). */}
      {showDebtPaydown ?? debtPaydown != null ? (
        <MovementLine spec="TX24" label="Abatimento de dívida" value={unknown || debtPaydown == null ? ABSENT : `−${fmt(Math.abs(debtPaydown))}`} />
      ) : null}
      {showReceived ?? received != null ? (
        <MovementLine spec="TX27" label="Empréstimo recebido" value={unknown || received == null ? ABSENT : `+${fmt(Math.abs(received))}`} />
      ) : null}
    </div>
  );
  return (
    <>
      {bar}
      {card}
    </>
  );
}
