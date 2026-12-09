import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

import { AnimNum } from "../../components/primitives.jsx";
import { currencyInfo } from "../../money/currencyRegistry.js";
import { SPACE, T } from "../../tokens";
import { G, TYPE } from "../../typography";
import { DisclosureChevron } from "../../components/DisclosureChevron.jsx";
import { fmtCount } from "../../formatters.js";

const LABELS = [
  { key: "receitas", full: "Receitas", short: "Rec" },
  { key: "despesas", full: "Despesas", short: "Desp" },
  { key: "resultado", full: "Resultado", short: "Result" },
];

const divider = { paddingRight: 14, marginRight: 14, borderRight: `1px solid ${T.border}` };

/* Estilo do valor da faixa (Geist Mono 13/800). Um só, para os três números de sempre e para os de Dívidas. */
const VALUE_STYLE = {
  ...G,
  fontFamily: "'Geist Mono',monospace",
  fontSize: 13,
  fontWeight: 800,
  whiteSpace: "nowrap",
  flexShrink: 0,
};

/* ── Faixa com Dívidas (B7, TX3–TX5, TX28–TX30, R-TX8) ────────────────────────────────────────────────────────────
   Quantos números existem no mês escolhe a FAMÍLIA de layouts; a largura medida da própria faixa só escolhe dentro dela.
   Cada modo vale quando a faixa >= max(limiar medido na prancha `TransacoesFaixaComputador`, largura que o conteúdo pede). */
export const STRIP_THRESHOLDS = Object.freeze({
  four: Object.freeze({ row: 880, grid2Beside: 520 }),
  five: Object.freeze({ row: 730, grid3: 420 }),
});
/* O que a caixa gasta fora das figuras: borda de 1 px dos dois lados + padding de 14 dos dois lados + o chevron (24) e o
   recuo dele (12). `DIVIDER_PX` = paddingRight + marginRight + borda do `divider`. */
const BOX_PX = 2 + 28 + 24 + 12;
const DIVIDER_PX = divider.paddingRight + divider.marginRight + 1;
const LABEL_GAP_PX = SPACE[6];
const LABEL_TRACKING = "0.08em";

/* A caixa da faixa, o botão ⌄ e o texto do detalhe: os mesmos nos dois layouts. */
const BOX_STYLE = {
  background: T.surface,
  border: `1px solid ${T.border}`,
  borderRadius: 11,
  padding: "8px 14px",
  minWidth: 0,
};
const chevronStyle = (expanded) => ({
  ...G,
  width: 24,
  height: 24,
  borderRadius: 7,
  border: `1px solid ${expanded ? "#BFD3FA" : T.border}`,
  background: expanded ? T.blueLight : T.surface,
  color: expanded ? T.blue : T.inkMid,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontSize: 11,
  cursor: "pointer",
  marginLeft: 12,
  flexShrink: 0,
});
const DETAIL_RULE = { gridColumn: "1 / -1", height: 1, background: T.border, margin: "10px 0" };
const DETAIL_TEXT = { ...G, fontSize: 11, color: T.inkLight, lineHeight: 1.45 };

/** O modo de layout de uma faixa de 4 ou 5 números. `needs` = larguras que o conteúdo pede (0 enquanto não medido). */
export function stripLayoutMode(count, width, needs = {}) {
  const w = width > 0 ? width : Infinity; // sem medida ainda: o layout mais largo, como a faixa de hoje
  if (count >= 5) {
    if (w >= Math.max(STRIP_THRESHOLDS.five.row, needs.row ?? 0)) return "row-top";
    if (w >= Math.max(STRIP_THRESHOLDS.five.grid3, needs.grid3 ?? 0)) return "grid3-top";
    return "grid2-top";
  }
  if (w >= Math.max(STRIP_THRESHOLDS.four.row, needs.row ?? 0)) return "row-beside";
  if (w >= Math.max(STRIP_THRESHOLDS.four.grid2Beside, needs.grid2 ?? 0)) return "grid2-beside";
  return "grid2-top";
}

const LAYOUT = {
  "row-beside": { cols: null, top: false, spec: "TX3" },
  "grid2-beside": { cols: 2, top: false, spec: "TX4" },
  "grid2-top": { cols: 2, top: true, spec: "TX5" },
  "row-top": { cols: null, top: true, spec: "TX29" },
  "grid3-top": { cols: 3, top: true, spec: "TX30" },
};

/**
 * Faixa de estatísticas do filtro — mora na MESMA linha do título.
 *
 * Antes eram três cards de 87 px numa faixa própria. A linha do título era quase
 * toda espaço vazio à direita; ocupá-la devolve ~100 px para a lista sem esconder
 * nada.
 *
 * A expansão acontece DENTRO deste card, não abaixo dele: a linha compacta e o
 * detalhe compartilham a mesma grade, então cada detalhe nasce embaixo do seu
 * próprio KPI — e o detalhe traz só o que a linha compacta não tem. O valor
 * nunca se repete.
 *
 * @param {number} receita Soma das receitas do filtro.
 * @param {number} despesa Despesa líquida (já com estornos abatidos), positiva.
 * @param {number} resultado Receitas menos despesas do filtro.
 * @param {boolean} unknown Ainda não sabemos: mostra "—", nunca "R$ 0,00".
 * @param {(v:number)=>string} fmt Formatador de moeda da página.
 */
export function TransactionsStats({
  receita,
  despesa,
  resultado,
  countReceita,
  countDespesa,
  countEstorno,
  totalEstorno,
  filteredCount = null,
  countsArePartial = false,
  stacked = false,
  unknown = false,
  expanded = false,
  onToggleExpanded,
  compactLabels = false,
  /* O detalhe rico do §07: maior lançamento de cada lado, quanto ainda está a
     pagar e quanto do resultado já entrou no saldo. Tudo `null` fora do modo
     live — o detalhe some por coluna, não o card inteiro. */
  maiorReceita = null,
  maiorDespesa = null,
  aPagarCount = null,
  aPagarDespesas = null,
  saldoLiquidado = null,
  fmt,
  /** Moeda dos totais (#268): recorte numa conta em euro → "€". `null` = real. */
  currency = null,
  /** Dívidas (B7): `debt_movements.paydown` → 4º número; `debt_movements.received` → “Empréstimo recebido”. `null` = não existe no mês. */
  debtPaydown = null,
  received = null,
  /** O número existe no mês mesmo sem total (`*_by_currency` presente e total `null`): aparece como “—”, nunca some nem vira 0. */
  showDebtPaydown = undefined,
  showReceived = undefined,
}) {
  const animPrefix = `${currencyInfo(currency || "BRL").symbol}\u00a0`;
  /* A faixa mede o PRÓPRIO box e escolhe o layout a partir dele.
     A viewport não serve de régua aqui: esta faixa divide a linha com o título,
     então em 1024 px de tela ela fica com 440 — e `compactLabels` era decidido
     por `viewportWidth < 1400`, que não sabe nada disso.
     Os limiares vieram de MEDIÇÃO, não de escolha (Chromium, 1024×640):
     três colunas com rótulo longo pedem 652 px; com rótulo curto, 560. Abaixo
     disso não cabe, e a faixa empilha (dois em cima, resultado embaixo) — o
     mesmo layout que o modo `stacked` já desenhava para o mobile.
     Valores muito maiores (milhões) empurram esses números para cima, e é por
     isso que o recorte das células abaixo existe: ele é a garantia de que nada
     volta a pintar por cima do vizinho, mesmo fora da escada. */
  const caixaRef = useRef(null);
  const [larguraMedida, setLarguraMedida] = useState(0);
  /* A faixa com Dívidas compara com os limiares da SPEC pela largura da CAIXA inteira (com borda), não pela interna. */
  const [larguraCaixa, setLarguraCaixa] = useState(0);
  useEffect(() => {
    const el = caixaRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([entry]) => {
      setLarguraMedida(Math.round(entry.target.clientWidth));
      setLarguraCaixa(Math.round(entry.target.offsetWidth));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  /* Dívidas: o que o conteúdo pede. Um medidor invisível (só existe com 4 ou 5 números) diz a largura natural de cada
     rótulo e de cada valor; os modos abaixo somam o que cada um precisa. Sem layout (jsdom) tudo mede 0 e só os limiares valem. */
  const hasPaydown = showDebtPaydown ?? debtPaydown != null;
  const hasReceived = showReceived ?? received != null;
  const nFig = 3 + (hasPaydown ? 1 : 0) + (hasReceived ? 1 : 0);
  const comDividas = nFig > 3;
  const medidorRef = useRef(null);
  const [medidas, setMedidas] = useState(null);
  const medidaChave = `${nFig}|${receita}|${despesa}|${resultado}|${debtPaydown}|${received}|${unknown}|${currency}`;
  /* Mede de novo quando os valores mudam, quando a janela muda e quando a fonte termina de carregar: com a fonte de
     reserva as larguras saem outras, e o layout escolhido sobre elas ficaria errado até a próxima mudança. */
  useLayoutEffect(() => {
    const el = medidorRef.current;
    if (!comDividas || !el) return undefined;
    let vivo = true;
    const read = (kind) =>
      [...el.querySelectorAll(`[data-measure="${kind}"]`)].map((n) => n.offsetWidth || 0);
    const medir = () => {
      if (vivo) setMedidas({ label: read("label"), labelMin: read("labelMin"), value: read("value") });
    };
    medir();
    window.addEventListener("resize", medir);
    document.fonts?.ready?.then(medir);
    return () => {
      vivo = false;
      window.removeEventListener("resize", medir);
    };
  }, [comDividas, medidaChave]);
  const empilhado = stacked || (larguraMedida > 0 && larguraMedida < 560);
  const rotulosCurtos = compactLabels || (larguraMedida > 0 && larguraMedida < 652);

  const despesaPositiva = despesa >= 0;
  /* Os KPIs ANIMAM até o novo valor. É o elo que faltava: a pessoa marca uma
     transação como paga e não vê efeito nenhum, porque o número está a 400 px
     dali — o movimento é o que liga a ação ao resultado. `AnimNum` já existe
     nas primitivas e é o mesmo usado na Visão Geral, então os dois lugares
     contam a mesma história do mesmo jeito. */
  const values = [
    { color: T.green, sinal: "+", valor: receita },
    { color: despesaPositiva ? T.red : T.green, sinal: "−", valor: Math.abs(despesa) },
    { color: resultado >= 0 ? T.green : T.red, sinal: resultado >= 0 ? "+" : "−", valor: Math.abs(resultado) },
  ];

  const figs = [
    { key: "receitas", label: "Receitas", color: values[0].color, sinal: values[0].sinal, valor: values[0].valor },
    { key: "despesas", label: "Despesas", color: values[1].color, sinal: values[1].sinal, valor: values[1].valor },
    { key: "resultado", label: "Resultado", color: values[2].color, sinal: values[2].sinal, valor: values[2].valor },
    ...(hasPaydown
      ? [{ key: "abatimento", label: "Abatimento de dívida", color: T.inkMid, sinal: "−", valor: debtPaydown == null ? null : Math.abs(debtPaydown) }]
      : []),
    ...(hasReceived
      ? [{ key: "recebido", label: "Empréstimo recebido", color: T.inkMid, sinal: "+", valor: received == null ? null : Math.abs(received), spec: "TX28" }]
      : []),
  ];
  /* O que a grade DESENHA: cada coluna vale `minmax(min-content, 1fr)` — iguais quando há folga, e nunca menores que o
     conteúdo. Então k colunas pedem a SOMA do item mais largo de cada coluna, mais os divisores entre elas e a caixa.
     Com o rótulo ao lado, ou em cima numa linha só, o item pede o texto inteiro; em grade com o rótulo em cima ele pode
     quebrar, e pede só a maior palavra (`labelMin`) ou o valor, o que for maior. */
  const needs = (() => {
    if (!medidas || medidas.label.length !== figs.length) return {};
    const { label: L, labelMin: LM, value: V } = medidas;
    const columns = (k, itemNeed) => {
      let sum = 0;
      for (let j = 0; j < k; j += 1) {
        let widest = 0;
        for (let i = j; i < figs.length; i += k) widest = Math.max(widest, itemNeed[i]);
        sum += widest;
      }
      return sum + (k - 1) * DIVIDER_PX + BOX_PX;
    };
    if (nFig >= 5) {
      /* Em linha o rótulo não quebra (a prancha mede com `white-space: nowrap`): pede o texto inteiro. Em 3 + 2 ele pode quebrar. */
      const inline = figs.map((_, i) => Math.max(L[i], V[i]));
      const wrapped = figs.map((_, i) => Math.max(LM[i] ?? 0, V[i]));
      return { row: columns(5, inline), grid3: columns(3, wrapped) };
    }
    const beside = figs.map((_, i) => L[i] + LABEL_GAP_PX + V[i]);
    return { row: columns(4, beside), grid2: columns(2, beside) };
  })();
  const modo = comDividas ? stripLayoutMode(nFig, larguraCaixa, needs) : null;

  /* `receita` vem do summary remoto (o filtro INTEIRO), enquanto `countReceita`
     conta só as linhas carregadas. Dividir um pelo outro dava uma "média" que
     podia estar 10× alta. Só mostramos a média quando os dois descrevem o mesmo
     conjunto — ou seja, quando não há paginação remota no meio. */
  const canAverage = !countsArePartial && countReceita > 0;
  const media = canAverage ? receita / countReceita : null;

  const mono = (text) => (
    <b style={{ fontFamily: "'Geist Mono',monospace", color: T.ink, fontWeight: 700 }}>{text}</b>
  );

  const loaded = (n) =>
    countsArePartial ? (
      <>
        {fmtCount(n)} carregada{n === 1 ? "" : "s"}
      </>
    ) : (
      <>
        {fmtCount(n)} lançamento{n === 1 ? "" : "s"}
      </>
    );

  /* A contagem do filtro é a da API (`filteredCount`), não a das linhas já
     carregadas: logo acima o cabeçalho da lista mostra a da API, e os dois se
     contradiriam — "347" no cabeçalho e "23 no filtro" aqui. */
  const totalNoFiltro = filteredCount ?? countReceita + countDespesa + countEstorno;

  /* A barra de liquidação NÃO é `saldoLiquidado / resultado` sem guarda.
     Nenhum dos dois tem sinal garantido: uma receita de R$ 1.000 em aberto com
     uma despesa de R$ 500 já paga dá resultado 500 e liquidado −500 — uma barra
     de progresso em −100%. E clamp também mente: com o liquidado negativo,
     `max(0, …)` devolve 0% e diz "nada entrou" onde o que entrou foi prejuízo.
     Os DOIS lados precisam ser não negativos; fora disso, não se desenha barra
     nenhuma e a tela mostra os dois valores. */
  const pctLiquidado =
    saldoLiquidado != null && resultado > 0 && saldoLiquidado >= 0
      ? Math.min(1, saldoLiquidado / resultado)
      : null;

  const pctMaiorDespesa =
    maiorDespesa && despesa > 0 ? Math.min(1, maiorDespesa.value / despesa) : null;

  const Barra = ({ pct, cor, titulo }) => (
    <div
      role="img"
      aria-label={titulo}
      title={titulo}
      style={{ height: 3, borderRadius: 99, background: T.border, marginTop: 5, overflow: "hidden" }}
    >
      <i style={{ display: "block", height: "100%", width: `${Math.round(pct * 100)}%`, background: cor }} />
    </div>
  );

  const maiorLinha = (item, sufixo = null) =>
    item ? (
      <>
        maior: <span style={{ color: T.inkMid }}>{item.description}</span> · {mono(fmt(item.value))}
        {sufixo}
      </>
    ) : null;

  const details = [
    countReceita > 0 ? (
      <>
        <div>
          {loaded(countReceita)}
          {media != null ? <> · média {mono(fmt(media))}</> : null}
        </div>
        {maiorReceita ? <div>{maiorLinha(maiorReceita)}</div> : null}
      </>
    ) : (
      "Nenhuma receita carregada"
    ),
    <>
      <div>
        {loaded(countDespesa)}
        {countEstorno > 0 ? (
          <>
            {" · "}
            <em style={{ fontStyle: "normal", color: T.green, fontWeight: 600 }}>
              {fmt(totalEstorno)} em estornos abatidos
            </em>
          </>
        ) : null}
      </div>
      {maiorDespesa ? (
        <div>
          {maiorLinha(
            maiorDespesa,
            pctMaiorDespesa != null ? <> — {Math.round(pctMaiorDespesa * 100)}% do total</> : null,
          )}
          {pctMaiorDespesa != null ? (
            <Barra
              pct={pctMaiorDespesa}
              cor="#F87171"
              titulo={`O maior gasto é ${Math.round(pctMaiorDespesa * 100)}% do total de despesas`}
            />
          ) : null}
        </div>
      ) : null}
    </>,
    <>
      {aPagarCount != null && aPagarCount > 0 ? (
        <div>
          <i
            aria-hidden="true"
            style={{
              display: "inline-block", width: 7, height: 7, marginRight: 5,
              border: `1.75px solid ${T.amber}`, borderRadius: "50%", boxSizing: "border-box",
            }}
          />
          {fmtCount(aPagarCount)} a pagar
          {aPagarDespesas ? <> somam {mono(fmt(aPagarDespesas))}</> : null}
        </div>
      ) : (
        <div>
          {fmtCount(totalNoFiltro)} transaç{totalNoFiltro === 1 ? "ão" : "ões"} no filtro
        </div>
      )}
      {saldoLiquidado != null ? (
        <div>
          {/* Com SINAL: `fmt` devolve o absoluto, e um liquidado de −74 saía
              como "R$ 74,00" — dizendo que entrou o oposto do que entrou. */}
          já entrou no saldo:{" "}
          <b
            style={{
              fontFamily: "'Geist Mono',monospace",
              fontWeight: 700,
              color: saldoLiquidado >= 0 ? T.green : T.red,
            }}
          >
            {saldoLiquidado >= 0 ? "+" : "−"}
            {fmt(Math.abs(saldoLiquidado))}
          </b>
          {pctLiquidado != null ? <> — {Math.round(pctLiquidado * 100)}%</> : null}
          {pctLiquidado != null ? (
            <Barra
              pct={pctLiquidado}
              cor={T.green}
              titulo={`${Math.round(pctLiquidado * 100)}% do resultado já entrou no saldo`}
            />
          ) : null}
        </div>
      ) : null}
    </>,
  ];

  if (comDividas) {
    const lay = LAYOUT[modo];
    const perRow = lay.cols ?? figs.length;
    return (
      <div
        ref={caixaRef}
        data-spec={lay.spec}
        data-layout={modo}
        style={{
          position: "relative",
          display: "grid",
          gridTemplateColumns: `repeat(${perRow}, minmax(min-content, 1fr)) auto`,
          rowGap: SPACE[8],
          alignItems: "start",
          ...BOX_STYLE,
        }}
      >
        {/* Medidor invisível: a largura natural de cada rótulo e de cada valor, sem quebra. Largura e altura zero com
            `overflow: hidden`: as larguras medidas continuam as naturais, mas ele não alarga a área rolável da página. */}
        <div ref={medidorRef} aria-hidden="true" style={{ position: "absolute", top: 0, left: 0, width: 0, height: 0, overflow: "hidden", visibility: "hidden", pointerEvents: "none", whiteSpace: "nowrap" }}>
          {figs.map((f) => (
            <span key={f.key} style={{ display: "inline-block" }}>
              <span data-measure="label" style={{ ...TYPE.tableHead, ...G, letterSpacing: LABEL_TRACKING, display: "inline-block", whiteSpace: "nowrap" }}>{f.label}</span>
              <span data-measure="labelMin" style={{ ...TYPE.tableHead, ...G, letterSpacing: LABEL_TRACKING, display: "inline-block", whiteSpace: "normal", width: "min-content" /* tokens-ok: medidor invisível da maior palavra do rótulo */ }}>{f.label}</span>
              <span data-measure="value" style={{ ...VALUE_STYLE, display: "inline-block" }}>{unknown || f.valor == null ? "—" : `${f.sinal}${animPrefix}${fmt(f.valor).replace(/^\D+/, "")}`}</span>
            </span>
          ))}
        </div>
        {figs.map((f, i) => {
          const lastInRow = (i + 1) % perRow === 0 || i === figs.length - 1;
          return (
            <div
              key={f.key}
              data-spec={f.spec}
              data-fig={f.key}
              style={{
                /* Posição EXPLÍCITA: cada figura na sua linha e coluna; o ⌄ fica na coluna extra da 1ª linha e nenhuma
                   figura cai nela (com 5 números em 2 colunas, a 5ª vai para a linha 3). */
                gridRow: Math.floor(i / perRow) + 1,
                gridColumn: (i % perRow) + 1,
                display: "flex",
                flexDirection: lay.top ? "column" : "row",
                alignItems: lay.top ? "flex-start" : "baseline",
                gap: lay.top ? SPACE[2] : SPACE[6],
                minWidth: 0,
                overflow: "hidden",
                ...(lastInRow ? null : divider),
              }}
            >
              <span
                data-spec="TX1"
                style={{
                  ...G,
                  ...TYPE.tableHead,
                  letterSpacing: LABEL_TRACKING,
                  color: T.inkGhost,
                  /* O rótulo QUEBRA linha quando está em cima; nunca some nem vira abreviação. Ao lado ele não quebra: o
                     modo só vale quando o texto inteiro cabe. */
                  minWidth: 0,
                  overflowWrap: "break-word",
                  whiteSpace: lay.top && modo !== "row-top" ? "normal" : "nowrap",
                }}
              >
                {f.label}
              </span>
              <span data-spec="TX2" style={{ ...VALUE_STYLE, color: unknown || f.valor == null ? T.inkLight : f.color }}>
                {unknown || f.valor == null ? "—" : (
                  <>
                    {f.sinal}
                    <AnimNum value={f.valor} prefix={animPrefix} />
                  </>
                )}
              </span>
            </div>
          );
        })}
        <button
          type="button"
          data-spec="TX6"
          onClick={onToggleExpanded}
          aria-expanded={expanded}
          aria-label={expanded ? "Recolher detalhes das estatísticas" : "Ver detalhes das estatísticas"}
          style={{ ...chevronStyle(expanded), gridColumn: perRow + 1, gridRow: 1 }}
        >
          <DisclosureChevron open={expanded} size={13} />
        </button>
        {expanded && !unknown ? (
          <>
            <div style={DETAIL_RULE} />
            {details.map((node, i) => (
              <div key={LABELS[i].key} style={{ gridColumn: "1 / -1", display: "flex", flexDirection: "column", minWidth: 0 }}>
                <div style={DETAIL_TEXT}>{node}</div>
              </div>
            ))}
          </>
        ) : null}
      </div>
    );
  }

  return (
    <div
      ref={caixaRef}
      data-spec="TX7"
      style={{
        display: "grid",
        /* Empilhado no mobile: três colunas de `rótulo + −R$ 1.234,56` com
           nowrap somam ~500 px de largura intrínseca, e o container do app tem
           `overflowX: hidden` — os números eram CORTADOS em silêncio, sem
           rolagem e sem transbordo que um teste de scrollWidth pegasse. */
        gridTemplateColumns: empilhado
          ? "minmax(0, 1fr) minmax(0, 1fr) auto"
          : "repeat(3, minmax(0, 1fr)) auto",
        alignItems: "center",
        ...BOX_STYLE,
      }}
    >
      {LABELS.map((l, i) => (
        <div
          key={l.key}
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 7,
            minWidth: 0,
            /* RECORTE, e não vazamento. Com `minWidth: 0` a célula encolhe
               abaixo do conteúdo, e como os dois spans são `nowrap` o texto
               saía da caixa e era desenhado POR CIMA da célula vizinha — "DESP
               −R$ 14.705,00RESULT" grudado, sem separação. `hidden` faz o
               excesso sumir em vez de invadir; qual dos dois some é decidido
               abaixo, e é sempre o rótulo. */
            overflow: "hidden",
            ...divider,
            // Empilhado: "Resultado" ocupa a linha inteira, como a faixa de KPIs
            // que este card substituiu já fazia no mobile.
            /* "1 / 3" e não "1 / -1": o chevron é o QUARTO item de uma grade
               de três colunas, então com o Resultado ocupando as três ele era
               empurrado para uma quarta linha, sozinho, deixando uma faixa
               vazia embaixo do card. Ocupando duas, sobra a terceira coluna
               para ele — que é onde ele já fica no layout de três colunas. */
            ...(empilhado && i === 2
              ? { gridColumn: "1 / 3", borderRight: "none", paddingRight: 0, marginRight: 0,
                  marginTop: 8, paddingTop: 8, borderTop: `1px solid ${T.border}` }
              : null),
            ...(empilhado && i === 1
              ? { borderRight: "none", paddingRight: 0, marginRight: 0 }
              : null),
          }}
        >
          <span
            style={{
              ...G,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: T.inkGhost,
              whiteSpace: "nowrap",
              /* O RÓTULO é quem cede. Ele é contexto; o número É a informação,
                 e um valor truncado ("−R$ 14.70…") não informa, engana. */
              minWidth: 0,
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {rotulosCurtos ? l.short : l.full}
          </span>
          <span
            style={{
              ...VALUE_STYLE,
              color: unknown ? T.inkLight : values[i].color,
            }}
          >
            {/* "—" e não "R$ 0,00": com a busca em espera, em voo ou falha, o
                valor é sempre zero porque a API nem respondeu. */}
            {unknown ? (
              "—"
            ) : (
              <>
                {values[i].sinal}
                {/* `prefix` com o U+00A0 de verdade: "R$&nbsp;" imprimiria a entidade
                    literal, porque React não decodifica HTML em string de JS. */}
                <AnimNum value={values[i].valor} prefix={animPrefix} />
              </>
            )}
          </span>
        </div>
      ))}

      <button
        type="button"
        onClick={onToggleExpanded}
        aria-expanded={expanded}
        aria-label={expanded ? "Recolher detalhes das estatísticas" : "Ver detalhes das estatísticas"}
        style={{
          ...chevronStyle(expanded),
          // Empilhado ele divide a linha com o Resultado: alinhar embaixo o põe
          // na altura do número, e não flutuando no meio das duas linhas.
          ...(empilhado ? { alignSelf: "end", marginBottom: 2 } : null),
        }}
      >
        <DisclosureChevron open={expanded} size={13} />
      </button>

      {expanded && !unknown ? (
        <>
          <div style={DETAIL_RULE} />
          {details.map((node, i) => (
            <div
              key={LABELS[i].key}
              style={{
                gridRow: stacked ? undefined : 3,
                display: "flex",
                flexDirection: "column",
                minWidth: 0,
                ...divider,
                ...(stacked
                  ? { gridColumn: "1 / -1", borderRight: "none", paddingRight: 0, marginRight: 0 }
                  : null),
              }}
            >
              <div style={DETAIL_TEXT}>{node}</div>
            </div>
          ))}
        </>
      ) : null}
    </div>
  );
}
