import { useCallback, useEffect, useRef, useState } from "react";

import { listPasskeys } from "../../../api/passkeys";
import { BottomSheet } from "../../components/BottomSheet.jsx";
import { RADIUS, SPACE, T } from "../../tokens";
import { G, TYPE } from "../../typography";
import { describeRegisterError, registerThisDevice } from "./passkeyActions.js";
import { PASSKEY_OFFER_EVENT } from "./passkeyEvents.js";
import { hasPlatformAuthenticator, passkeyMethodName, passkeyMethodPhrase, readPasskeyEnvironment } from "./passkeyPlatform.js";

const WIDE_QUERY = "(min-width: 768px)";
export const offerDismissedKey = (userId) => `fincla_passkey_offer_dismissed:${userId}`;

const isWide = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(WIDE_QUERY).matches;

function readDismissed(userId) {
  try { return window.localStorage.getItem(offerDismissedKey(userId)) === "1"; } catch { return false; }
}
function writeDismissed(userId) {
  try { window.localStorage.setItem(offerDismissedKey(userId), "1"); } catch { /* sem armazenamento: o convite pode voltar */ }
}

/** Conteúdo comum da folha (celular) e do diálogo (computador). */
function OfferBody({ method, phrase, busy, message, onAccept, onDismiss }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[16], marginTop: SPACE[8] }}>
      <p style={{ ...G, fontSize: 16, lineHeight: 1.5, color: T.ink, margin: 0 }}>
        Use {phrase} para entrar no Fincla sem digitar a senha.
      </p>
      {message && <p role="alert" style={{ ...G, ...TYPE.support, color: T.red, margin: 0 }}>{message}</p>}
      <button type="button" onClick={onAccept} disabled={busy}
        style={{ ...G, ...TYPE.buttonMobile, minHeight: 48, border: "none", borderRadius: RADIUS.chip, background: busy ? T.inkFaint : T.ink, color: T.surface, cursor: busy ? "not-allowed" : "pointer" }}>
        {busy ? "Ativando…" : `Ativar ${method}`}
      </button>
      <button type="button" onClick={onDismiss} disabled={busy}
        style={{ ...G, ...TYPE.buttonMobile, minHeight: 48, border: "none", borderRadius: RADIUS.chip, background: "none", color: T.inkMid, cursor: "pointer" }}>
        Agora não
      </button>
    </div>
  );
}

const TITLE = "Entrar mais rápido da próxima vez?";

function OfferDialog({ children, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.querySelector("button")?.focus();
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={TITLE} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      style={{ position: "fixed", inset: 0, background: "rgba(15,15,13,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: SPACE[16] }}>
      <div ref={ref} style={{ background: T.surface, borderRadius: RADIUS.modal, padding: SPACE[24], maxWidth: 420, width: "100%", boxSizing: "border-box" }}>
        <h2 style={{ ...G, fontSize: 18, fontWeight: 800, color: T.ink, margin: 0 }}>{TITLE}</h2>
        {children}
      </div>
    </div>
  );
}

/**
 * Convite "Entrar mais rápido da próxima vez?", mostrado UMA vez depois de um login por SENHA.
 * Mora num root próprio (ver `mountPasskeyOffer`): ouve o aviso que o `useSession` dispara, então não depende de tela.
 * Só aparece com autenticador do aparelho, sem nenhuma passkey na conta e sem recusa anterior neste aparelho.
 */
export function PasskeyOffer() {
  const [userId, setUserId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const wide = isWide();
  const env = readPasskeyEnvironment();

  useEffect(() => {
    let alive = true;
    const onOffer = async (event) => {
      const id = event.detail?.userId;
      if (!id || readDismissed(id)) return;
      try {
        if (!(await hasPlatformAuthenticator())) return;
        const existing = await listPasskeys();
        if (!alive || existing.length > 0) return;
        setMessage("");
        setUserId(id);
      } catch {
        /* sem convite: nunca atrapalha o login */
      }
    };
    window.addEventListener(PASSKEY_OFFER_EVENT, onOffer);
    return () => { alive = false; window.removeEventListener(PASSKEY_OFFER_EVENT, onOffer); };
  }, []);

  const close = useCallback(() => {
    if (userId) writeDismissed(userId);
    setUserId(null);
  }, [userId]);

  const accept = useCallback(async () => {
    setBusy(true);
    setMessage("");
    try {
      await registerThisDevice();
      close();
    } catch (error) {
      // Já cadastrado ou falha: a mensagem fica na folha; cancelar o diálogo do sistema só volta ao estado normal.
      const text = describeRegisterError(error);
      if (text) setMessage(text);
    } finally {
      setBusy(false);
    }
  }, [close]);

  if (!userId) return null;
  const body = <OfferBody method={passkeyMethodName(env)} phrase={passkeyMethodPhrase(env)} busy={busy} message={message} onAccept={accept} onDismiss={close} />;
  if (wide) return <OfferDialog onClose={close}>{body}</OfferDialog>;
  return <BottomSheet native title={TITLE} closeLabel="Fechar" testIdPrefix="passkey-offer" trapFocus onClose={close}>{body}</BottomSheet>;
}
