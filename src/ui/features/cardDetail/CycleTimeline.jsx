import { BAR_H, RADIUS, SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { daysBetween, ddmm, plural } from "../cards/model/format.js";
import { cycleBar, cycleMarkers } from "../cards/model/invoiceStatus.js";

/**
 * FA.10 (N17): a linha do ciclo em 3 marcos (Ciclo · Fecha · Vence), sem o 4º "Paga". Paga não tem a linha: devolve só a
 * frase "Paga em DD/MM · R$ X" (FA.07). `fill` é o % da barra de cada marco (0–100); `strong` = marco atingido ou em curso.
 * Sem `spending_pace` some só o marco "Ciclo".
 */
export function cycleTimeline({ invoice, pace, today }) {
  if (invoice.status === "paid") return { paid: true, paidLine: cycleMarkers(invoice, pace).paidLine, markers: [] };
  const closed = invoice.status === "closed";
  const markers = [];
  if (pace?.cycleStart && pace?.cycleEnd) {
    const bar = cycleBar(invoice, pace, today);
    const open = !closed && bar.percent != null;
    markers.push({
      id: "cycle", title: `Ciclo ${ddmm(pace.cycleStart)}–${ddmm(pace.cycleEnd)}`,
      sub: open ? bar.labels[1] : null, fill: closed ? 100 : bar.percent ?? 0, strong: true,
    });
  }
  const toClose = daysBetween(today, invoice.closingDate);
  markers.push({
    id: "close", title: `Fecha ${ddmm(invoice.closingDate)}`,
    sub: closed ? "fechou" : toClose == null || toClose < 0 ? null : toClose === 0 ? "hoje" : `em ${plural(toClose, "dia", "dias")}`,
    fill: closed ? 100 : 0, strong: true,
  });
  let dueSub = null;
  let dueFill = 0;
  if (closed) {
    const toDue = daysBetween(today, invoice.dueDate);
    const span = daysBetween(invoice.closingDate, invoice.dueDate);
    const elapsed = daysBetween(invoice.closingDate, today);
    if (invoice.isOverdue) {
      dueFill = 100;
      dueSub = invoice.daysOverdue != null ? `venceu há ${plural(invoice.daysOverdue, "dia", "dias")}` : "venceu";
    } else {
      dueSub = toDue == null ? null : toDue === 0 ? "vence hoje" : `em ${plural(toDue, "dia", "dias")}`;
      dueFill = span > 0 && elapsed != null ? Math.min(100, Math.max(0, Math.round((elapsed / span) * 100))) : 0;
    }
  }
  markers.push({ id: "due", title: `Vence ${ddmm(invoice.dueDate)}`, sub: dueSub, fill: dueFill, strong: closed });
  return { paid: false, paidLine: null, markers };
}

const trackOf = (fill) => (fill >= 100 ? T.ink : fill <= 0 ? T.border : `linear-gradient(90deg, ${T.ink} ${fill}%, ${T.border} ${fill}%)`);

export function CycleTimeline({ model }) {
  if (model.paid || model.markers.length === 0) return null;
  return (
    <div data-testid="cycle-timeline" style={{ display: "grid", gridTemplateColumns: `repeat(${model.markers.length}, minmax(0, 1fr))`, gap: SPACE[8] }}>
      {model.markers.map((m) => (
        <div key={m.id} data-marker={m.id} data-fill={m.fill} style={{ display: "flex", flexDirection: "column", gap: SPACE[2], minWidth: 0 }}>
          <div aria-hidden="true" style={{ height: BAR_H.thin, borderRadius: RADIUS.pill, background: trackOf(m.fill) }} />
          <span style={{ ...(m.strong ? TYPE.stateTag : TYPE.rowMeta), color: m.strong ? T.ink : T.inkLight }}>{m.title}</span>
          {m.sub ? <span style={{ ...TYPE.rowMeta, color: m.strong ? T.ink : T.inkLight }}>{m.sub}</span> : null}
        </div>
      ))}
    </div>
  );
}
