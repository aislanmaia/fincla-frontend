import React from "react";
import { ChevronLeft } from "lucide-react";

import { BottomSheet } from "../../components/BottomSheet.jsx";
import { SideDrawer } from "../../components/SideDrawer.jsx";
import { Btn } from "../../components/primitives.jsx";
import { RADIUS, SIZE, SPACE, T, TOUCH_TARGET } from "../../tokens";
import { TYPE } from "../../typography";
import { monthName } from "../cards/model/format.js";
import { FigureRow } from "../cardDetail/FigureRow.jsx";
import { LevelTag, LEVELS } from "./AttentionCard.jsx";

const GROUPS = [["urgent", "URGENTE"], ["attention", "ATENÇÃO"], ["ok", "EM DIA"]];
const MARK_PAID = "Marcar como paga";

/** Nota do detalhe (TI.91), para os avisos que se resolvem pagando. */
const paidNote = (alert) => `Se você já pagou no banco, marque como paga: o aviso some e o limite do ${alert.cardName} volta a bater.`;

function Swatch({ color, size = SIZE.swatchMd }) {
  return <span aria-hidden="true" style={{ width: size, height: size, borderRadius: RADIUS.swatch, background: color ?? T.categoryNeutral, flex: "none" }} />;
}

function AlertItem({ alert, color, onPick }) {
  return (
    <button
      type="button"
      onClick={() => onPick(alert)}
      style={{ display: "grid", gridTemplateColumns: `${SIZE.alertTagCol}px ${SIZE.swatchMd}px minmax(0,1fr) 16px`, alignItems: "center", gap: SPACE[10], width: "100%", minHeight: 52, boxSizing: "border-box", padding: 0, border: "none", borderTop: `1px solid ${T.grayLight}`, background: "transparent", font: "inherit", color: T.ink, textAlign: "left", cursor: "pointer" }} // tokens-ok: item de 52 (TI.85)
    >
      <LevelTag level={alert.level} />
      <Swatch color={color} />
      <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
        <span style={{ ...TYPE.rowName, color: T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{alert.cardName} · {alert.text}</span>
        {alert.detail ? <span style={{ ...TYPE.rowMeta, color: T.inkLight, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{alert.detail}</span> : null}
      </span>
      <span aria-hidden="true" style={{ color: T.inkFaint }}>›</span>
    </button>
  );
}

function AlertList({ alerts, colorOf, onPick }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[16] }}>
      {GROUPS.map(([level, name]) => {
        const items = alerts.filter((a) => a.level === level);
        if (items.length === 0) return null;
        return (
          <div key={level} role="group" aria-label={`${LEVELS[level].label}: ${items.length}`} style={{ display: "flex", flexDirection: "column" }}>
            <b style={{ ...TYPE.groupLabel, color: T.inkLight, padding: `${SPACE[6]}px 0` }}>{name} · {items.length}</b>
            {items.map((a) => <AlertItem key={a.id} alert={a} color={colorOf(a.cardId)} onPick={onPick} />)}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Detalhe do aviso, no padrão da gaveta de avisos da Visão Geral: etiqueta do nível (do tamanho do texto, nunca esticada), a frase,
 * os números em linhas "rótulo · valor" (as do grupo "De onde vem o uso" com o rótulo do grupo antes), os botões empilhados na
 * largura toda e a nota de cálculo embaixo. `drawer`: no computador o nome do aviso e o "‹" ficam no cabeçalho do `SideDrawer`;
 * na folha do celular seguem aqui dentro.
 */
function AlertDetail({ alert, color, drawer = false, onBack, onAction }) {
  const payable = alert.kind === "overdue" || alert.kind === "due-soon";
  const actions = alert.actions ?? [];
  let lastGroup = null;
  return (
    <div data-testid="alert-detail" style={{ display: "flex", flexDirection: "column", gap: SPACE[16] }}>
      {drawer ? null : (
        <button type="button" onClick={onBack} style={{ ...TYPE.rowName, display: "inline-flex", alignItems: "center", gap: SPACE[4], alignSelf: "flex-start", minHeight: TOUCH_TARGET, padding: 0, border: "none", background: "transparent", color: T.blue, cursor: "pointer" }}>
          <ChevronLeft size={16} aria-hidden="true" />Avisos
        </button>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}>
        <span style={{ alignSelf: "flex-start", display: "flex" }}><LevelTag level={alert.level} /></span>
        {drawer ? null : (
          <h2 style={{ ...TYPE.drawerTitle, margin: 0, color: T.ink, display: "flex", alignItems: "center", gap: SPACE[10] }}>
            <Swatch color={color} size={SIZE.swatchLg} />{alert.cardName} · {alert.text}
          </h2>
        )}
        {alert.detail ? <span style={{ ...TYPE.rowText, color: T.inkMid }}>{alert.detail}</span> : null}
      </div>
      {(alert.facts ?? []).length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column" }}>
          {alert.facts.map((f) => {
            const heading = f.group && f.group !== lastGroup ? f.group : null;
            lastGroup = f.group ?? null;
            return (
              <React.Fragment key={`${f.group ?? ""}-${f.label}`}>
                {heading ? <span style={{ ...TYPE.rowMeta, color: T.inkLight, margin: `${SPACE[12]}px 0 ${SPACE[4]}px` }}>{heading}</span> : null}
                <FigureRow row={f} />
              </React.Fragment>
            );
          })}
        </div>
      ) : null}
      <div style={{ display: "flex", flexDirection: "column", gap: SPACE[10], paddingTop: SPACE[8] }}>
        {actions.map((label, i) => (
          <Btn key={label} variant={i === 0 ? "dark" : "secondary"} size="lg" full onClick={() => onAction(alert, label)}>{label}</Btn>
        ))}
        {payable ? <span style={{ ...TYPE.note, color: T.inkLight }}>{paidNote(alert)}</span> : null}
      </div>
    </div>
  );
}

/**
 * Gaveta de avisos (TI.80–TI.92; folha no celular, TI.93). A lista agrupa por Urgente/Atenção/Em dia; tocar num aviso mostra o
 * detalhe na MESMA gaveta, com "‹ Avisos" para voltar. `onAction(alert, label)` faz a ação do botão ("Marcar como paga", "Ver fatura", …):
 * quem usa liga ao `useCardActions()`. O aviso aberto é lembrado pelo id: se ele some depois de uma ação (a fatura foi paga), a gaveta volta à lista.
 */
export function AlertsPanel({ alerts, month, isMobile = false, colorOf = () => null, onAction, onClose }) {
  const [openId, setOpenId] = React.useState(null);
  const open = alerts.find((a) => a.id === openId) ?? null;
  const title = `O que precisa da sua atenção · ${monthName(month)}`;
  const content = open ? (
    <AlertDetail alert={open} color={colorOf(open.cardId)} drawer={!isMobile} onBack={() => setOpenId(null)} onAction={onAction} />
  ) : (
    <AlertList alerts={alerts} colorOf={colorOf} onPick={(a) => setOpenId(a.id)} />
  );
  if (isMobile) {
    return (
      <BottomSheet title={open ? `${open.cardName} · ${open.text}` : title} ariaLabel={title} native trapFocus onClose={onClose}>
        {open ? null : <span style={{ ...TYPE.rowMeta, color: T.inkLight, display: "block", paddingBottom: SPACE[8] }}>Toque num aviso para ver o detalhe</span>}
        {content}
      </BottomSheet>
    );
  }
  return (
    <SideDrawer title={open ? `${open.cardName} · ${open.text}` : title} subtitle={open ? null : "Toque num aviso para ver o detalhe"} ariaLabel={title} onBack={open ? () => setOpenId(null) : null} backLabel="Avisos" appearance="panel" width={SIZE.drawerW} closeSize={TOUCH_TARGET} view={open ? "detail" : "list"} onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: SPACE[14] }}>{content}</div>
    </SideDrawer>
  );
}

export { MARK_PAID };
