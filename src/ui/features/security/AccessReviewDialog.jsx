import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { cancelOrganizationInvitation, removeMember } from "../../../api/organizations";
import { unlinkWhatsAppPhone } from "../../../api/whatsappConnections";
import { useFocusTrap } from "../../components/useFocusTrap.js";
import { RADIUS, SPACE, T } from "../../tokens";
import { G, TYPE } from "../../typography";
import { memberIdentity } from "./memberIdentity.js";
import { loadAccessReview } from "./accessReviewData.js";

const TITLE = "Sua senha foi trocada. Confira quem ainda tem acesso à sua conta.";
const LOAD_ERROR = "Não conseguimos carregar a lista agora. A troca de senha continua valendo.";

const button = { ...G, ...TYPE.buttonSm, minHeight: 44, padding: "0 14px", borderRadius: RADIUS.chip, cursor: "pointer" };
const ghost = { ...button, background: "none", border: `1px solid ${T.border}`, color: T.ink };
const danger = { ...ghost, color: T.red, borderColor: `${T.red}55` };

function Row({ rowKey, label, detail, action, confirmCopy, onRun, state, onAsk, onBack }) {
  const removed = state?.status === "removed";
  return (
    <li style={{ display: "flex", flexDirection: "column", gap: SPACE[8], padding: `${SPACE[12]}px 0`, borderBottom: `1px solid ${T.border}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: SPACE[12], flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 160 }}>
          <div style={{ ...G, ...TYPE.support, color: removed ? T.inkLight : T.ink, fontWeight: 700, textDecoration: removed ? "line-through" : "none", wordBreak: "break-all" }}>{label}</div>
          {detail && <div style={{ ...G, ...TYPE.support, color: T.inkMid }}>{detail}</div>}
        </div>
        {removed
          ? <span style={{ ...G, ...TYPE.support, color: T.inkMid, fontWeight: 700 }}>Removido</span>
          : state?.status === "confirm" || state?.status === "busy"
            ? null
            : <button type="button" aria-label={`${action} ${label}`} onClick={() => onAsk(rowKey)} style={danger}>{action}</button>}
      </div>
      {(state?.status === "confirm" || state?.status === "busy") && (
        <div style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}>
          <p style={{ ...G, ...TYPE.support, color: T.ink, margin: 0 }}>{confirmCopy}</p>
          <div style={{ display: "flex", gap: SPACE[8] }}>
            <button type="button" onClick={() => onBack(rowKey)} disabled={state.status === "busy"} style={ghost}>Voltar</button>
            <button type="button" onClick={() => onRun(rowKey)} disabled={state.status === "busy"} style={{ ...button, background: T.red, border: "none", color: T.surface }}>
              {state.status === "busy" ? "Removendo…" : "Confirmar remoção"}
            </button>
          </div>
        </div>
      )}
      {state?.error && <p role="alert" style={{ ...G, ...TYPE.support, color: T.red, margin: 0 }}>{state.error}</p>}
    </li>
  );
}

function Section({ title, children }) {
  return (
    <div style={{ marginTop: SPACE[16] }}>
      <h3 style={{ ...G, ...TYPE.support, color: T.inkMid, fontWeight: 800, margin: 0, textTransform: "uppercase", letterSpacing: "0.06em" }}>{title}</h3>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{children}</ul>
    </div>
  );
}

/**
 * Revisão depois da troca de senha: mostra os números de WhatsApp, os membros e os convites pendentes que a pessoa pode
 * remover. Nada sai sozinho; cada remoção pede confirmação e o item fica na lista marcado "Removido". Sem nada para
 * revisar, não aparece (chama `onClose` direto).
 */
export function AccessReviewDialog({ user, onClose }) {
  const [phase, setPhase] = useState("loading"); // loading | error | ready
  const [sections, setSections] = useState([]);
  const [rows, setRows] = useState({});
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const userId = user?.id;

  const load = useCallback(async () => {
    setPhase("loading");
    try {
      const next = await loadAccessReview({ id: userId });
      if (next.length === 0) { closeRef.current?.(); return; }
      setSections(next);
      setPhase("ready");
    } catch {
      setPhase("error");
    }
  }, [userId]);
  useEffect(() => { void load(); }, [load]);

  const visible = phase === "ready" || phase === "error";
  useFocusTrap(ref, visible);
  useEffect(() => {
    if (!visible) return undefined;
    const onKey = (e) => { if (e.key === "Escape") closeRef.current?.(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [visible]);

  const set = (key, patch) => setRows((r) => ({ ...r, [key]: patch }));
  const ask = (key) => set(key, { status: "confirm" });
  const back = (key) => set(key, undefined);
  // Trava por ref: dois cliques antes do React desligar o botão não mandam dois pedidos.
  const inFlight = useRef(new Set());
  const run = (key, fn) => async () => {
    if (inFlight.current.has(key)) return;
    inFlight.current.add(key);
    set(key, { status: "busy" });
    try { await fn(); set(key, { status: "removed" }); }
    catch { set(key, { status: "confirm", error: "Não foi possível remover agora. Tente de novo." }); }
    finally { inFlight.current.delete(key); }
  };
  const common = { onAsk: ask, onBack: back };

  if (!visible) return null;
  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(15,23,35,0.35)", display: "flex", alignItems: "center", justifyContent: "center", padding: SPACE[16] }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="access-review-title"
        style={{ background: T.surface, borderRadius: RADIUS.modal, width: "100%", maxWidth: 520, maxHeight: "90dvh", overflowY: "auto", padding: SPACE[24], boxSizing: "border-box" }}>
        <h2 id="access-review-title" style={{ ...G, fontSize: 18, fontWeight: 800, color: T.ink, margin: 0, lineHeight: 1.35 }}>{TITLE}</h2>
        {phase === "error" ? (
          <div style={{ marginTop: SPACE[16], display: "flex", flexDirection: "column", gap: SPACE[12] }}>
            <p role="alert" style={{ ...G, ...TYPE.support, color: T.red, margin: 0 }}>{LOAD_ERROR}</p>
            <div style={{ display: "flex", gap: SPACE[8] }}>
              <button type="button" onClick={() => { void load(); }} style={{ ...button, background: T.ink, border: "none", color: T.surface }}>Tentar de novo</button>
              <button type="button" onClick={onClose} style={ghost}>Fechar</button>
            </div>
          </div>
        ) : (
          <>
            <p style={{ ...G, ...TYPE.support, color: T.inkMid, margin: `${SPACE[8]}px 0 0` }}>Nada é removido sozinho. Se reconhecer a pessoa ou o número, é só deixar como está.</p>
            {sections.map((s) => (
              <section key={s.organizationId} style={{ marginTop: SPACE[24] }}>
                <h3 style={{ ...G, fontSize: 15, fontWeight: 800, color: T.ink, margin: 0 }}>{s.name}</h3>
                {s.phones.length > 0 && (
                  <Section title="WhatsApp vinculado">
                    {s.phones.map((p) => {
                      const key = `phone:${p.id}`;
                      return <Row key={key} rowKey={key} label={p.phone_number} action="Remover" confirmCopy="Este número deixa de falar com o Fincla. Remover?" state={rows[key]} onRun={run(key, () => unlinkWhatsAppPhone(p.id))} {...common} />;
                    })}
                  </Section>
                )}
                {s.members.length > 0 && (
                  <Section title="Pessoas com acesso">
                    {s.members.map((m) => {
                      const key = `member:${s.organizationId}:${m.user_id}`;
                      const who = memberIdentity(m);
                      return <Row key={key} rowKey={key} label={who.label} detail={who.detail} action="Remover" confirmCopy="Esta pessoa perde o acesso à conta. Remover?" state={rows[key]} onRun={run(key, () => removeMember(s.organizationId, m.user_id))} {...common} />;
                    })}
                  </Section>
                )}
                {s.invites.length > 0 && (
                  <Section title="Convites pendentes">
                    {s.invites.map((i) => {
                      const key = `invite:${i.id}`;
                      return <Row key={key} rowKey={key} label={i.email} action="Cancelar convite" confirmCopy="O convite deixa de valer. Cancelar?" state={rows[key]} onRun={run(key, () => cancelOrganizationInvitation(s.organizationId, i.id))} {...common} />;
                    })}
                  </Section>
                )}
              </section>
            ))}
            <div style={{ marginTop: SPACE[24], display: "flex", justifyContent: "flex-end" }}>
              <button type="button" onClick={onClose} style={{ ...button, background: T.ink, border: "none", color: T.surface }}>Pronto</button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
