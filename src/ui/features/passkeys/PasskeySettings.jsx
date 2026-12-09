import { useCallback, useEffect, useState } from "react";
import { Fingerprint } from "lucide-react";

import { deletePasskey, listPasskeys } from "../../../api/passkeys";
import { handleApiError } from "../../../api/client";
import { useClientView } from "../clientView/clientViewContext.js";
import { SectionCard, SectionHeader } from "../settings/SectionCard.jsx";
import { RADIUS, SPACE, T } from "../../tokens";
import { G, TYPE } from "../../typography";
import { describeRegisterError, isApiError, registerThisDevice, resumeRegistration } from "./passkeyActions.js";
import { PASSKEYS_CHANGED_EVENT } from "./passkeyEvents.js";
import { PasswordPrompt, usePasswordRequest } from "./PasskeyPasswordPrompt.jsx";
import { hasWebAuthn } from "./passkeyPlatform.js";

const COPY = {
  title: "Entrar sem senha",
  sub: "Use Face ID, digital ou a trava de tela do aparelho.",
  unsupported: "Este navegador não permite entrar sem senha.",
  empty: "Nenhum aparelho cadastrado ainda.",
  confirm: "Remover este aparelho? Ele deixará de entrar sem senha.",
  loadFailed: "Não foi possível carregar seus aparelhos agora.",
  removeFailed: "Não foi possível remover agora. Tente de novo.",
  added: "Aparelho ativado.",
  tapToContinue: "Tocar para continuar",
};

const note = { ...G, ...TYPE.support, color: T.inkMid, margin: 0 };
const outlineBtn = { ...G, ...TYPE.buttonSm, minHeight: 44, padding: `0 ${SPACE[16]}px`, background: "none", color: T.ink, border: `1px solid ${T.border}`, borderRadius: RADIUS.chip, cursor: "pointer" };

/** O backend manda UTC; sem designador de fuso (formato antigo) também é UTC, nunca hora local. */
export const parseUtc = (iso) => new Date(/(Z|[+-]\d\d:?\d\d)$/i.test(iso) ? iso : `${iso}Z`);
const fmtDate = (iso) => parseUtc(iso).toLocaleDateString("pt-BR");
const fmtDay = (iso) => parseUtc(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

/**
 * Bloco "Entrar sem senha" do Perfil (aba Conta): lista os aparelhos cadastrados, remove (com confirmação) e
 * ativa este aparelho. Some na visão de cliente do consultor.
 */
export function PasskeySettings() {
  const { isClientView } = useClientView();
  const supported = hasWebAuthn();
  const [items, setItems] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState(null);
  const [message, setMessage] = useState({ text: "", kind: "info" });
  // Opções já obtidas quando o sistema recusou por gesto expirado: "Tocar para continuar" retoma num toque novo.
  const [pending, setPending] = useState(null);
  const passwordRequest = usePasswordRequest();
  const { request: requestPassword } = passwordRequest;

  // Relê a lista na abertura e sempre que o servidor pode tê-la mudado (ex.: troca de senha remove as biometrias).
  useEffect(() => {
    if (isClientView) return undefined;
    let alive = true;
    const load = () => {
      listPasskeys()
        .then((list) => { if (alive) { setItems(list); setLoadError(false); } })
        .catch(() => { if (alive) setLoadError(true); });
    };
    load();
    window.addEventListener(PASSKEYS_CHANGED_EVENT, load);
    return () => { alive = false; window.removeEventListener(PASSKEYS_CHANGED_EVENT, load); };
  }, [isClientView]);

  const activate = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setMessage({ text: "", kind: "info" });
    try {
      const created = pending ? await resumeRegistration(pending) : await registerThisDevice({ requestPassword });
      setPending(null);
      setLoadError(false);
      setItems((current) => [...(current ?? []), created]);
      setMessage({ text: COPY.added, kind: "info" });
    } catch (error) {
      setPending(error?.pendingCeremony ?? null);
      const text = describeRegisterError(error);
      if (text) setMessage({ text, kind: "error" });
    } finally {
      setBusy(false);
    }
  }, [busy, pending, requestPassword]);

  const remove = useCallback(async (id) => {
    if (busy) return;
    setBusy(true);
    setMessage({ text: "", kind: "info" });
    try {
      await deletePasskey(id);
      setItems((current) => (current ?? []).filter((item) => item.id !== id));
      setLoadError(false);
      setConfirmId(null);
    } catch (error) {
      setMessage({ text: isApiError(error) ? handleApiError(error) : COPY.removeFailed, kind: "error" });
    } finally {
      setBusy(false);
    }
  }, [busy]);

  if (isClientView) return null;

  return (
    <SectionCard>
      <SectionHeader icon={<Fingerprint size={16} color={T.blue} />} title={COPY.title} sub={COPY.sub} />
      <div style={{ padding: "16px 24px", display: "flex", flexDirection: "column", gap: SPACE[12] }}>
        {!supported && <p style={note}>{COPY.unsupported}</p>}
        {loadError && <p role="alert" style={{ ...note, color: T.red }}>{COPY.loadFailed}</p>}
        {supported && items && items.length === 0 && <p style={note}>{COPY.empty}</p>}
        {items?.length > 0 && (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: SPACE[12] }}>
            {items.map((item) => (
              <li key={item.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[12], flexWrap: "wrap" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ ...G, ...TYPE.rowName, color: T.ink }}>{item.name || "Aparelho"}</div>
                  <div style={{ ...G, ...TYPE.support, color: T.inkMid }}>
                    Cadastrado em {fmtDate(item.created_at)} · {item.last_used_at ? `Último uso ${fmtDay(item.last_used_at)}` : "Ainda não usado"}
                  </div>
                </div>
                {confirmId === item.id ? (
                  <div role="group" aria-label={COPY.confirm} style={{ display: "flex", flexDirection: "column", gap: SPACE[8], alignItems: "flex-end" }}>
                    <span style={{ ...G, ...TYPE.support, color: T.ink }}>{COPY.confirm}</span>
                    <div style={{ display: "flex", gap: SPACE[8] }}>
                      <button type="button" onClick={() => setConfirmId(null)} disabled={busy} style={outlineBtn}>Cancelar</button>
                      <button type="button" onClick={() => { void remove(item.id); }} disabled={busy} style={{ ...outlineBtn, color: T.red, borderColor: `${T.red}66` }}>Remover aparelho</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => setConfirmId(item.id)} disabled={busy} aria-label={`Remover ${item.name || "aparelho"}`} style={outlineBtn}>Remover</button>
                )}
              </li>
            ))}
          </ul>
        )}
        {passwordRequest.prompt && (
          <PasswordPrompt key={passwordRequest.prompt.id} incorrect={passwordRequest.prompt.incorrect}
            onSubmit={passwordRequest.submit} onCancel={passwordRequest.cancel} />
        )}
        {supported && !passwordRequest.prompt && (
          <button type="button" onClick={() => { void activate(); }} disabled={busy} style={{ ...outlineBtn, alignSelf: "flex-start", opacity: busy ? 0.6 : 1 }}>
            {pending ? COPY.tapToContinue : "Ativar neste aparelho"}
          </button>
        )}
        {message.text && <p role={message.kind === "error" ? "alert" : "status"} style={{ ...note, color: message.kind === "error" ? T.red : T.inkMid }}>{message.text}</p>}
      </div>
    </SectionCard>
  );
}
