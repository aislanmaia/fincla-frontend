import { WebAuthnAbortService } from "@simplewebauthn/browser";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { SESSION_ENDED_EVENT, getSessionUserId, isSessionReady } from "../../../pwa/sessionSignal.js";
import { BottomSheet } from "../../components/BottomSheet.jsx";
import { useFocusTrap } from "../../components/useFocusTrap.js";
import { RADIUS, SPACE, T } from "../../tokens";
import { G, TYPE } from "../../typography";
import { describeRegisterError, registerThisDevice, resumeRegistration } from "./passkeyActions.js";
import { PasswordPrompt, usePasswordRequest } from "./PasskeyPasswordPrompt.jsx";
import { PASSKEY_OFFER_EVENT } from "./passkeyEvents.js";
import { hasPlatformAuthenticator, passkeyMethodName, passkeyMethodPhrase, readPasskeyEnvironment } from "./passkeyPlatform.js";

const ROUTE_RECHECK_MS = 500;
const WIDE_QUERY = "(min-width: 768px)";
export const offerDismissedKey = (userId) => `fincla_passkey_offer_dismissed:${userId}`;

/** Telas em que um convite atrapalha: pagamento, consentimento OAuth, onboarding e login. */
const BLOCKED_ROUTES = /^\/(checkout|oauth|onboarding|login)(\/|$)/;
export const offerAllowedHere = (pathname) => !BLOCKED_ROUTES.test(pathname || "");

const isWide = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(WIDE_QUERY).matches;

function readDismissed(userId) {
  try { return window.localStorage.getItem(offerDismissedKey(userId)) === "1"; } catch { return false; }
}
function writeDismissed(userId) {
  try { window.localStorage.setItem(offerDismissedKey(userId), "1"); } catch { /* sem armazenamento: o convite pode voltar */ }
}

/** Conteúdo comum da folha (celular) e do diálogo (computador). */
function OfferBody({ method, phrase, busy, message, tapToContinue, onAccept, onDismiss, passwordRequest }) {
  if (passwordRequest.prompt) {
    return (
      <div style={{ marginTop: SPACE[8] }}>
        <PasswordPrompt key={passwordRequest.prompt.id} incorrect={passwordRequest.prompt.incorrect}
          onSubmit={passwordRequest.submit} onCancel={passwordRequest.cancel} />
      </div>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[16], marginTop: SPACE[8] }}>
      <p style={{ ...G, fontSize: 16, lineHeight: 1.5, color: T.ink, margin: 0 }}>
        Use {phrase} para entrar no Fincla sem digitar a senha.
      </p>
      {message && <p role="alert" style={{ ...G, ...TYPE.support, color: T.red, margin: 0 }}>{message}</p>}
      <button type="button" onClick={onAccept} disabled={busy}
        style={{ ...G, ...TYPE.buttonMobile, minHeight: 48, border: "none", borderRadius: RADIUS.chip, background: busy ? T.inkFaint : T.ink, color: T.surface, cursor: busy ? "not-allowed" : "pointer" }}>
        {busy ? "Ativando…" : tapToContinue ? "Tocar para continuar" : `Ativar ${method}`}
      </button>
      <button type="button" onClick={onDismiss} disabled={busy}
        style={{ ...G, ...TYPE.buttonMobile, minHeight: 48, border: "none", borderRadius: RADIUS.chip, background: "none", color: T.inkMid, cursor: "pointer" }}>
        Agora não
      </button>
    </div>
  );
}

const TITLE = "Entrar mais rápido da próxima vez?";

/** Diálogo do computador. `dismissible` falso (ativando) = Esc e fundo não fecham. */
function OfferDialog({ children, onClose, dismissible }) {
  const ref = useRef(null);
  const titleId = useId();
  // Prende o Tab dentro e devolve o foco a quem o tinha ao abrir.
  useFocusTrap(ref, true);
  useEffect(() => {
    ref.current?.querySelector("button")?.focus();
  }, []);
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && dismissible) onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, dismissible]);
  return (
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={(e) => { if (e.target === e.currentTarget && dismissible) onClose(); }}
      style={{ position: "fixed", inset: 0, background: T.scrimDeep, display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: SPACE[16] }}>
      <div ref={ref} style={{ background: T.surface, borderRadius: RADIUS.modal, padding: SPACE[24], maxWidth: 420, width: "100%", boxSizing: "border-box" }}>
        <h2 id={titleId} style={{ ...G, ...TYPE.drawerSubtitle, color: T.ink, margin: 0 }}>{TITLE}</h2>
        {children}
      </div>
    </div>
  );
}

/**
 * Convite "Entrar mais rápido da próxima vez?", mostrado depois de um login por SENHA feito na TELA DE LOGIN.
 * Mora num root próprio (ver `mountPasskeyOffer`) e ouve o aviso que o `LoginPage` dispara.
 * Só abre se, na hora, a sessão estiver pronta (do mesmo usuário), com onboarding concluído e fora de
 * checkout/oauth/onboarding/login; do contrário não mostra e não guarda para depois.
 * Também exige autenticador do aparelho e que ESTE aparelho ainda não tenha ativado nem recusado (flag local por usuário,
 * gravada ao ativar com sucesso ou no "Agora não"); passkeys de outros aparelhos da conta não contam.
 * Fecha sozinho quando a sessão acaba.
 */
export function PasskeyOffer() {
  const [userId, setUserId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(null);
  const acceptGen = useRef(0);
  const passwordRequest = usePasswordRequest();
  const { request: requestPassword, cancel: cancelPassword } = passwordRequest;
  const wide = isWide();
  const env = readPasskeyEnvironment();

  // Fechar por fim de sessão ou rota: a ativação em voo perde a vez (não chama o `verify` depois) e o sistema é abortado.
  const abortInFlight = useCallback(() => {
    acceptGen.current += 1;
    cancelPassword();
    WebAuthnAbortService.cancelCeremony();
  }, [cancelPassword]);

  useEffect(() => {
    let alive = true;
    const ready = (id) => isSessionReady() && getSessionUserId() === id && offerAllowedHere(window.location.pathname);
    const onOffer = async (event) => {
      const { userId: id, onboardingRequired } = event.detail ?? {};
      if (!id || onboardingRequired !== false || readDismissed(id) || !ready(id)) return;
      try {
        if (!(await hasPlatformAuthenticator())) return;
        // A sessão pode ter acabado ou mudado de tela enquanto perguntávamos: confere de novo, sem fila.
        // Não olha as passkeys da conta: o convite é uma vez por APARELHO (ativou ou recusou aqui).
        if (!alive || readDismissed(id) || !ready(id)) return;
        setMessage("");
        setPending(null);
        setUserId(id);
      } catch {
        /* sem convite: nunca atrapalha o login */
      }
    };
    const onSessionEnded = () => { abortInFlight(); setUserId(null); setBusy(false); setMessage(""); setPending(null); };
    window.addEventListener(PASSKEY_OFFER_EVENT, onOffer);
    window.addEventListener(SESSION_ENDED_EVENT, onSessionEnded);
    return () => {
      alive = false;
      window.removeEventListener(PASSKEY_OFFER_EVENT, onOffer);
      window.removeEventListener(SESSION_ENDED_EVENT, onSessionEnded);
    };
  }, [abortInFlight]);

  // Um redirecionamento tardio (ex.: para /checkout) pode chegar com o convite já aberto: fecha sem recusa permanente.
  useEffect(() => {
    if (!userId) return undefined;
    const recheck = () => {
      if (isSessionReady() && getSessionUserId() === userId && offerAllowedHere(window.location.pathname)) return;
      abortInFlight();
      setUserId(null);
      setBusy(false);
      setPending(null);
    };
    const timer = window.setInterval(recheck, ROUTE_RECHECK_MS);
    window.addEventListener("popstate", recheck);
    return () => { window.clearInterval(timer); window.removeEventListener("popstate", recheck); };
  }, [userId, abortInFlight]);

  // Esc, fundo, "Fechar" e arrasto só fecham: voltam no próximo login por senha. Nada disso vale durante a ativação.
  const close = useCallback(() => { if (!busy) setUserId(null); }, [busy]);
  // Só o "Agora não" explícito é recusa permanente neste aparelho.
  const refuse = useCallback(() => {
    if (busy) return;
    if (userId) writeDismissed(userId);
    setUserId(null);
  }, [busy, userId]);

  const accept = useCallback(async () => {
    const gen = ++acceptGen.current;
    const isCurrent = () => acceptGen.current === gen;
    setBusy(true);
    setMessage("");
    try {
      await (pending ? resumeRegistration(pending, { isCurrent }) : registerThisDevice({ requestPassword, isCurrent }));
      if (!isCurrent()) return;
      writeDismissed(userId);
      setBusy(false);
      setPending(null);
      setUserId(null);
    } catch (error) {
      if (!isCurrent()) return;
      // Já cadastrado ou falha: a mensagem fica no convite; cancelar o diálogo do sistema só volta ao estado normal.
      setPending(error?.pendingCeremony ?? null);
      const text = describeRegisterError(error);
      if (text) setMessage(text);
      setBusy(false);
    }
  }, [pending, requestPassword, userId]);

  if (!userId) return null;
  const body = <OfferBody method={passkeyMethodName(env)} phrase={passkeyMethodPhrase(env)} busy={busy} message={message} tapToContinue={Boolean(pending)} onAccept={accept} onDismiss={refuse} passwordRequest={passwordRequest} />;
  if (wide) return <OfferDialog onClose={close} dismissible={!busy}>{body}</OfferDialog>;
  return <BottomSheet native title={TITLE} closeLabel="Fechar" testIdPrefix="passkey-offer" trapFocus dismissible={!busy} onClose={close}>{body}</BottomSheet>;
}
