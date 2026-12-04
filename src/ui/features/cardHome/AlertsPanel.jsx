import React from "react";
import { ChevronLeft } from "lucide-react";

import { BottomSheet } from "../../components/BottomSheet.jsx";
import { SideDrawer } from "../../components/SideDrawer.jsx";
import { Btn } from "../../components/primitives.jsx";
import { RADIUS, SIZE, SPACE, T, TOUCH_TARGET } from "../../tokens";
import { TYPE } from "../../typography";
import { monthName } from "../cards/model/format.js";
import { LevelTag, LEVELS } from "./AttentionCard.jsx";

const GROUPS = [["urgent", "URGENTE"], ["attention", "ATENÇÃO"], ["ok", "EM DIA"]];
const MARK_PAID = "Marcar como paga";

/** Nota do detalhe (TI.91), para os avisos que se resolvem pagando. */
const paidNote = (alert) => `Se você já pagou no banco, marque como paga: o aviso some e o limite do ${alert.cardName} volta a bater.`;

function Swatch({ color, size = SIZE.swatchMd }) {
  return <span aria-hidden="true" style={{ width: size, height: size, borderRadius: RADIUS.swatch, background: color ?? T.categoryNeutral, flex: "none" }} />;
}

function AlertItem({ alert, color, onPick, first }) {
  return (
    <button
      type="button"
      onClick={() => onPick(alert)}
      style={{ display: "grid", gridTemplateColumns: `${SIZE.alertTagCol}px ${SIZE.swatchMd}px minmax(0,1fr) 16px`, alignItems: "center", gap: SPACE[10], width: "100%", minHeight: 52, boxSizing: "border-box", padding: 0, border: "none", borderTop: first ? "none" : `1px solid ${T.grayLight}`, background: "transparent", font: "inherit", color: T.ink, textAlign: "left", cursor: "pointer" }} // tokens-ok: item de 52 (TI.85)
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
    <div style={{ display: "flex", flexDirection: "column" }}>
      {GROUPS.map(([level, name]) => {
        const items = alerts.filter((a) => a.level === level);
        if (items.length === 0) return null;
        return (
          <div key={level} role="group" aria-label={`${LEVELS[level].label}: ${items.length}`} style={{ display: "flex", flexDirection: "column" }}>
            <b style={{ ...TYPE.groupLabel, color: T.inkLight, padding: `${SPACE[6]}px 0` }}>{name} · {items.length}</b>
            {items.map((a, i) => <AlertItem key={a.id} alert={a} color={colorOf(a.cardId)} onPick={onPick} first={i === 0} />)}
          </div>
        );
      })}
    </div>
  );
}

/** `drawer`: na gaveta do computador o nome do aviso e o "‹" ficam no cabeçalho do `SideDrawer`; na folha do celular seguem aqui dentro. */
function AlertDetail({ alert, color, drawer = false, onBack, onAction }) {
  const payable = alert.kind === "overdue" || alert.kind === "due-soon";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[14] }}>
      {drawer ? null : (
        <button type="button" onClick={onBack} style={{ ...TYPE.rowName, display: "inline-flex", alignItems: "center", gap: SPACE[4], alignSelf: "flex-start", minHeight: TOUCH_TARGET, padding: 0, border: "none", background: "transparent", color: T.blue, cursor: "pointer" }}>
          <ChevronLeft size={16} aria-hidden="true" />Avisos
        </button>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: SPACE[10] }}>
        <LevelTag level={alert.level} />
        {drawer ? null : <h2 style={{ ...TYPE.drawerTitle, margin: 0, color: T.ink, display: "flex", alignItems: "center", gap: SPACE[10] }}>
          <Swatch color={color} size={SIZE.swatchLg} />{alert.cardName} · {alert.text}
        </h2>}
        {alert.detail ? <span style={{ ...TYPE.rowText, color: T.inkMid }}>{alert.detail}</span> : null}
      </div>
      {(alert.facts ?? []).map((f) => (
        <div key={f.label} style={{ display: "flex", justifyContent: "space-between", gap: SPACE[16], minHeight: 40, alignItems: "center", borderTop: `1px solid ${T.grayLight}` }}>
          <span style={{ ...TYPE.rowText, color: T.inkLight }}>{f.label}</span>
          <span style={{ ...TYPE.rowName, color: T.ink, textAlign: "right" }}>{f.value}</span>
        </div>
      ))}
      {payable ? <span style={{ ...TYPE.support, color: T.inkMid }}>{paidNote(alert)}</span> : null}
      <div style={{ display: "flex", gap: SPACE[8], flexWrap: "wrap" }}>
        {(alert.actions ?? []).map((label, i) => (
          <Btn key={label} variant={i === 0 ? "dark" : "secondary"} size="lg" onClick={() => onAction(alert, label)}>{label}</Btn>
        ))}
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
