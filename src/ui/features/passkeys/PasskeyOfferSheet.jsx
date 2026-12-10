import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";

import { useFocusTrap } from "../../components/useFocusTrap.js";
import { T } from "../../tokens";
import { G } from "../../typography";
import { PasswordPrompt } from "./PasskeyPasswordPrompt.jsx";

/** Azuis das ondas e do anel: sem equivalente em `T` (onda #3B82F6, anel claro #DBEAFE, círculo do erro #93C5FD). */
const WAVE = "#3B82F6";
const RING = "#DBEAFE";
const CIRCLE_ERROR = "#93C5FD";
const MOVING = { fast: "1.2s", slow: "2.4s" };

/** Só keyframes e classes do convite (nada de html/body). Movimento reduzido: sem ondas, respiro nem brilho. */
const CSS = `
@keyframes fpWave{0%{transform:scale(1);opacity:.5}100%{transform:scale(1.9);opacity:0}}
@keyframes fpBreath{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}
@keyframes fpGlow{0%{box-shadow:0 0 0 0 rgba(37,99,235,.55)}70%{box-shadow:0 0 0 10px rgba(37,99,235,0)}100%{box-shadow:0 0 0 0 rgba(37,99,235,0)}}
@keyframes fpSpin{to{transform:rotate(360deg)}}
@keyframes fpOkPop{0%{transform:scale(.6);opacity:0}60%{transform:scale(1.08);opacity:1}100%{transform:scale(1)}}
@keyframes fpSheetIn{from{transform:translateY(100%)}}
@keyframes fpFadeIn{from{opacity:0}}
.fp-sheet,.fp-sheet button{outline:none}
.fp-kb .fp-sheet button:focus-visible{outline:2px solid ${T.blue};outline-offset:3px}
.fp-kb .fp-sheet button[data-primary]:focus-visible{outline-color:${T.ink}}
@media (prefers-reduced-motion: reduce){
.fp-wave{animation:none!important;opacity:.15!important}
.fp-core,.fp-glow,.fp-ok,.fp-sheet,.fp-scrim{animation:none!important}
.fp-spin{animation-duration:3s!important}}
`;

const svgProps = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" };

function FingerprintIcon({ size, stroke = 1.8, color }) {
  return (
    <svg {...svgProps} width={size} height={size} strokeWidth={stroke} stroke={color ?? "currentColor"}>
      <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" /><path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
      <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" /><path d="M2 12a10 10 0 0 1 18-6" /><path d="M2 16h.01" />
      <path d="M21.8 16c.2-2 .131-5.354 0-6" /><path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
      <path d="M8.65 22c.21-.66.45-1.32.57-2" /><path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
    </svg>
  );
}
function FaceIcon({ size, stroke = 1.8, color }) {
  return (
    <svg {...svgProps} width={size} height={size} strokeWidth={stroke} stroke={color ?? "currentColor"}>
      <path d="M3 8V6a3 3 0 0 1 3-3h2" /><path d="M16 3h2a3 3 0 0 1 3 3v2" /><path d="M21 16v2a3 3 0 0 1-3 3h-2" />
      <path d="M8 21H6a3 3 0 0 1-3-3v-2" /><path d="M9 9v1.5" /><path d="M15 9v1.5" /><path d="M12 9v4h-1" /><path d="M9 16c1.7 1.3 4.3 1.3 6 0" />
    </svg>
  );
}
const MethodIcon = ({ kind, ...rest }) => (kind === "face" ? <FaceIcon {...rest} /> : <FingerprintIcon {...rest} />);

const Bolt = () => <svg {...svgProps} width="18" height="18" strokeWidth="2"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" /></svg>;
const Shield = () => <svg {...svgProps} width="18" height="18" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>;
const Key = () => <svg {...svgProps} width="18" height="18" strokeWidth="2"><circle cx="7.5" cy="15.5" r="4.5" /><path d="m10.7 12.3 9.3-9.3M17 6l3 3M15 8l2 2" /></svg>;
const Retry = () => <svg {...svgProps} width="20" height="20" strokeWidth="2"><path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" /></svg>;

const base = { ...G };
const primaryBtn = { ...base, marginTop: 20, alignSelf: "stretch", height: 52, minHeight: 44, border: 0, borderRadius: 14, background: T.blue, color: T.surface, fontSize: 16, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", gap: 10, cursor: "pointer" };
const textBtn = (disabled) => ({ ...base, marginTop: 6, alignSelf: "stretch", height: 48, minHeight: 44, border: 0, background: "none", color: disabled ? T.inkFaint : T.inkMid, fontSize: 15, fontWeight: 500, cursor: disabled ? "not-allowed" : "pointer" });

function Bullets({ copy, dim, marginTop }) {
  const rows = [[Bolt, copy.fast], [Shield, copy.stays], [Key, copy.password]];
  return (
    <ul data-testid="passkey-offer-bullets" style={{ opacity: dim ? 0.45 : 1, listStyle: "none", margin: `${marginTop}px 0 0`, padding: 0, alignSelf: "stretch", display: "flex", flexDirection: "column", gap: 14 }}>
      {rows.map(([Icon, [strong, rest]]) => (
        <li key={strong} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
          <span style={{ flex: "none", width: 36, height: 36, borderRadius: 10, background: T.grayLight, display: "flex", alignItems: "center", justifyContent: "center", color: T.ink }}><Icon /></span>
          <span style={{ fontSize: 15, lineHeight: 1.4, color: T.inkMid }}><strong style={{ color: T.ink, fontWeight: 600 }}>{strong}</strong>{rest}</span>
        </li>
      ))}
    </ul>
  );
}

/** Círculo azul com o símbolo; ondas (devagar no convite, rápidas ao ativar), anel girando ao ativar, ponto vermelho no erro. */
function Emblem({ copy, phase }) {
  const activating = phase === "activating";
  const failed = phase === "error";
  const dur = activating ? MOVING.fast : MOVING.slow;
  const step = activating ? [0, 0.4, 0.8] : [0, 0.8, 1.6];
  const wave = (delay) => ({ position: "absolute", left: 30, top: 30, width: 72, height: 72, borderRadius: 36, background: WAVE, opacity: 0, animation: `fpWave ${dur} cubic-bezier(.2,.6,.3,1) ${delay}s infinite` });
  return (
    <div data-testid="passkey-offer-emblem" data-phase={phase} style={{ position: "relative", marginTop: 24, width: 132, height: 132, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
      {!failed && step.map((delay) => <span key={delay} className="fp-wave" aria-hidden="true" style={wave(delay)} />)}
      {activating && <span className="fp-spin" aria-hidden="true" style={{ position: "absolute", left: 22, top: 22, width: 88, height: 88, boxSizing: "border-box", borderRadius: 44, border: `3px solid ${RING}`, borderTopColor: T.blue, animation: "fpSpin .9s linear infinite" }} />}
      <div className="fp-core" style={{ position: "relative", width: 72, height: 72, borderRadius: 36, background: failed ? CIRCLE_ERROR : T.blue, boxShadow: failed ? "none" : "0 6px 20px rgba(37,99,235,0.35)", display: "flex", alignItems: "center", justifyContent: "center", animation: activating || failed ? "none" : "fpBreath 2.4s ease-in-out infinite" }}>
        <MethodIcon kind={copy.icon} size={40} color={T.surface} />
      </div>
      {failed && (
        <span aria-hidden="true" style={{ position: "absolute", right: 22, bottom: 22, width: 30, height: 30, borderRadius: 15, background: T.red, border: `3px solid ${T.surface}`, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg {...svgProps} width="14" height="14" strokeWidth="3" stroke={T.surface}><path d="M12 6v7" /><path d="M12 18h.01" /></svg>
        </span>
      )}
    </div>
  );
}

const Lines = ({ lines }) => lines.map((line, i) => <span key={line}>{i > 0 && <br />}{line}</span>);

function MiniLogin({ copy, email }) {
  return (
    <div data-testid="passkey-offer-preview" aria-hidden="true" style={{ marginTop: 12, borderRadius: 20, background: T.bg, border: `1px solid ${T.border}`, padding: "20px 20px 22px", display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ width: 16, height: 16, borderRadius: 4, background: T.blue }} />
        <span style={{ fontSize: 13, fontWeight: 700, color: T.ink }}>Fincla</span>
      </div>
      <span style={{ fontSize: 17, fontWeight: 700, color: T.ink }}>Bom ver você de volta</span>
      <div style={{ height: 36, border: `1px solid ${T.border}`, borderRadius: 9, background: T.surface, display: "flex", alignItems: "center", padding: "0 10px", fontSize: 13, color: T.inkGhost, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{email}</div>
      <div className="fp-glow" style={{ position: "relative", height: 46, boxSizing: "border-box", borderRadius: 11, background: T.blueLight, border: `1.5px solid ${CIRCLE_ERROR}`, color: T.blueDeep, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, fontSize: 14, fontWeight: 600, animation: "fpGlow 2.4s ease-out infinite" }}>
        <MethodIcon kind={copy.icon} size={18} stroke={2} />
        {copy.loginLabel}
        <span style={{ position: "absolute", right: -8, top: -12, height: 22, padding: "0 8px", borderRadius: 11, background: T.ink, color: T.surface, fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center" }}>novo</span>
      </div>
      <span style={{ alignSelf: "center", fontSize: 12, color: T.inkGhost }}>ou entrar com a senha</span>
    </div>
  );
}

function Success({ copy, email, profilePath, titleId, onDone }) {
  const stepNum = { flex: "none", width: 26, height: 26, borderRadius: 13, background: T.blueLight, fontSize: 13, fontWeight: 700, color: T.blueDeep, display: "flex", alignItems: "center", justifyContent: "center" };
  return (
    <>
      <div className="fp-ok" style={{ alignSelf: "center", marginTop: 18, width: 56, height: 56, borderRadius: 28, background: T.green, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: `0 0 0 8px ${T.greenLight}`, animation: "fpOkPop .5s ease-out both" }}>
        <svg {...svgProps} width="30" height="30" strokeWidth="2.6" stroke={T.surface}><path d="M20 6 9 17l-5-5" /></svg>
      </div>
      <h2 id={titleId} style={{ ...base, margin: "18px 0 0", fontSize: 22, fontWeight: 700, color: T.ink, letterSpacing: "-0.01em", textAlign: "center" }}>{copy.doneTitle}</h2>
      <p style={{ ...base, margin: "6px 0 0", fontSize: 16, lineHeight: 1.45, color: T.inkMid, textAlign: "center" }}>Da próxima vez, entre assim:</p>
      <MiniLogin copy={copy} email={email} />
      <ol style={{ listStyle: "none", margin: "18px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        <li style={{ display: "flex", gap: 12, alignItems: "center" }}><span style={stepNum}>1</span><span style={{ fontSize: 15, lineHeight: 1.4, color: T.inkMid }}>Toque em <strong style={{ color: T.ink }}>{copy.loginLabel}</strong></span></li>
        <li style={{ display: "flex", gap: 12, alignItems: "center" }}><span style={stepNum}>2</span><span style={{ fontSize: 15, lineHeight: 1.4, color: T.inkMid }}>{copy.step2}</span></li>
      </ol>
      <p style={{ ...base, margin: "14px 0 0", fontSize: 13, lineHeight: 1.45, color: T.inkGhost }}>Para ver ou remover, vá em {profilePath}.</p>
      <button type="button" data-primary onClick={onDone} style={{ ...primaryBtn, marginTop: 18, alignSelf: "auto" }}>Entendi</button>
    </>
  );
}

/**
 * Folha (celular) ou diálogo (computador) do convite, um estado por vez:
 * `invite` | `activating` | `error` | `success`. Só desenha; quem decide é o `PasskeyOffer`.
 * Em `activating` nada fecha (Esc, fundo, ✕, "Agora não").
 */
export function PasskeyOfferSheet({ phase, copy, wide, email, message, retryLabel, passwordRequest, onAccept, onRefuse, onClose, onDone }) {
  const titleId = useId();
  const panelRef = useRef(null);
  const activating = phase === "activating";
  const dismissible = !activating;
  const askingPassword = Boolean(passwordRequest?.prompt);
  const rootRef = useRef(null);
  // Anel de foco só para quem navega por teclado: o foco inicial (programático) e o toque não o mostram.
  useFocusTrap(panelRef, true);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const onKeyDown = (e) => { if (e.key === "Tab") root.classList.add("fp-kb"); };
    const onPointer = () => root.classList.remove("fp-kb");
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("pointerdown", onPointer, true);
    return () => { document.removeEventListener("keydown", onKeyDown, true); document.removeEventListener("pointerdown", onPointer, true); };
  }, []);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && dismissible) onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [dismissible, onClose]);

  // O foco acompanha o estado: botão principal quando há um; a própria folha enquanto ativa (botões desligados).
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const target = el.querySelector("[data-primary]:not([disabled])") ?? el.querySelector("input");
    (target ?? el).focus({ preventScroll: true });
  }, [phase, askingPassword]);

  const profilePath = wide ? "Perfil" : "Mais › Perfil";
  let content;
  if (askingPassword) {
    content = (
      <>
        <h2 id={titleId} style={{ ...base, margin: "28px 0 14px", fontSize: 22, fontWeight: 700, color: T.ink, textAlign: "center" }}>Confirme sua senha</h2>
        <div style={{ alignSelf: "stretch" }}>
          <PasswordPrompt key={passwordRequest.prompt.id} incorrect={passwordRequest.prompt.incorrect} onSubmit={passwordRequest.submit} onCancel={passwordRequest.cancel} />
        </div>
      </>
    );
  } else if (phase === "success") {
    content = <Success copy={copy} email={email} profilePath={profilePath} titleId={titleId} onDone={onDone} />;
  } else {
    const title = activating ? copy.busyTitle : phase === "error" ? "Não deu para ativar agora" : copy.title;
    const text = activating ? copy.busyText : phase === "error" ? [copy.errorText] : copy.text;
    content = (
      <>
        <Emblem copy={copy} phase={phase} />
        <h2 id={titleId} style={{ ...base, margin: "14px 0 0", fontSize: 24, fontWeight: 700, color: T.ink, textAlign: "center", letterSpacing: "-0.01em" }}>{title}</h2>
        <p style={{ ...base, margin: "6px 0 0", fontSize: 16, lineHeight: 1.45, color: T.inkMid, textAlign: "center" }}><Lines lines={text} /></p>
        {phase === "error" && (
          <div role="alert" style={{ ...base, marginTop: 18, alignSelf: "stretch", display: "flex", alignItems: "flex-start", gap: 10, padding: "12px 14px", borderRadius: 12, background: T.redLight, border: `1px solid ${T.redBorder}`, color: T.redDeep }}>
            <svg {...svgProps} width="18" height="18" strokeWidth="2" style={{ flex: "none", marginTop: 1 }}><circle cx="12" cy="12" r="10" /><path d="M12 8v4" /><path d="M12 16h.01" /></svg>
            <span style={{ fontSize: 14, lineHeight: 1.4 }}>{message}</span>
          </div>
        )}
        <Bullets copy={copy} dim={activating} marginTop={phase === "error" ? 18 : 22} />
        <button type="button" data-primary onClick={onAccept} disabled={activating} aria-live={activating ? "polite" : undefined}
          style={{ ...primaryBtn, cursor: activating ? "progress" : "pointer" }}>
          {activating && <span className="fp-spin" aria-hidden="true" style={{ width: 18, height: 18, boxSizing: "border-box", borderRadius: 9, border: "2.5px solid rgba(255,255,255,0.35)", borderTopColor: T.surface, animation: "fpSpin .8s linear infinite" }} />}
          {!activating && phase === "error" && <Retry />}
          {!activating && phase !== "error" && <MethodIcon kind={copy.icon} size={20} stroke={2} />}
          {activating ? "Ativando…" : phase === "error" ? retryLabel : copy.accept}
        </button>
        <button type="button" onClick={onRefuse} disabled={activating} style={textBtn(activating)}>Agora não</button>
      </>
    );
  }

  const showClose = phase !== "success" && !askingPassword;
  const panelStyle = {
    position: "relative", background: T.surface, boxSizing: "border-box", outline: "none", display: "flex", flexDirection: "column", alignItems: "stretch", overflowY: "auto", maxHeight: "92dvh",
    overscrollBehavior: "contain", boxShadow: T.sheet, padding: "10px 24px calc(28px + env(safe-area-inset-bottom, 0px))", ...G,
    ...(wide ? { width: "100%", maxWidth: 420, borderRadius: 24 } : { width: "100%", borderRadius: "24px 24px 0 0" }),
    animation: wide ? "fpFadeIn .2s ease-out both" : "fpSheetIn .5s cubic-bezier(0.32,0.72,0,1) backwards",
  };
  return createPortal(
    <div ref={rootRef} data-testid="passkey-offer-root" style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", flexDirection: "column", justifyContent: wide ? "center" : "flex-end", alignItems: wide ? "center" : "stretch", padding: wide ? 16 : 0 }}>
      <style>{CSS}</style>
      <div className="fp-scrim" data-testid="passkey-offer-backdrop" aria-hidden="true" onClick={() => { if (dismissible) onClose(); }}
        style={{ position: "absolute", inset: 0, background: T.scrim, animation: "fpFadeIn .22s ease-out both" }} />
      <div ref={panelRef} className="fp-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-busy={activating || undefined} tabIndex={-1} style={panelStyle}>
        {!wide && <div aria-hidden="true" style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, background: T.inkFaint, flex: "none" }} />}
        {showClose && (
          <button type="button" aria-label="Fechar" disabled={activating} onClick={onClose} data-testid="passkey-offer-close"
            style={{ position: "absolute", right: 12, top: 12, width: 44, height: 44, border: 0, background: "none", display: "flex", alignItems: "center", justifyContent: "center", color: activating ? "#D1D5DB" : T.inkMid, cursor: activating ? "not-allowed" : "pointer" }}>
            <svg {...svgProps} width="20" height="20" strokeWidth="2"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        )}
        <div style={{ display: "flex", flexDirection: "column", alignItems: phase === "success" ? "stretch" : "center" }}>{content}</div>
      </div>
    </div>,
    document.body,
  );
}
