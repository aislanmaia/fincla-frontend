import { useCallback, useEffect, useRef, useState } from "react";

import { RADIUS, SPACE, T } from "../../tokens";
import { G, TYPE } from "../../typography";
import { WRONG_PASSWORD } from "./passkeyActions.js";

export const PASSWORD_PROMPT_LABEL = "Senha atual";
const EXPLAIN = "Confirme sua senha atual para cadastrar uma biometria.";

/**
 * Pedido de senha para `registerThisDevice({ requestPassword })`. `request({ incorrect })` abre o formulário e
 * devolve a senha digitada (ou `null` se o usuário cancelar/sair); `prompt` é o estado a renderizar.
 */
export function usePasswordRequest() {
  const [prompt, setPrompt] = useState(null);
  const resolver = useRef(null);
  const counter = useRef(0);

  const settle = useCallback((value) => {
    const resolve = resolver.current;
    resolver.current = null;
    setPrompt(null);
    resolve?.(value);
  }, []);
  const request = useCallback(({ incorrect = false } = {}) => new Promise((resolve) => {
    resolver.current?.(null);
    resolver.current = resolve;
    counter.current += 1;
    setPrompt({ incorrect, id: counter.current });
  }), []);
  // Sair da tela com o pedido aberto = desistir.
  useEffect(() => () => { resolver.current?.(null); resolver.current = null; }, []);

  return { prompt, request, submit: settle, cancel: useCallback(() => settle(null), [settle]) };
}

/** Formulário curto (cabe no celular): senha atual, "Senha incorreta" quando o backend recusa, Confirmar/Cancelar. */
export function PasswordPrompt({ incorrect, onSubmit, onCancel }) {
  const [value, setValue] = useState("");
  const inputRef = useRef(null);
  useEffect(() => { inputRef.current?.focus(); }, []);
  const submit = (event) => {
    event.preventDefault();
    if (value) onSubmit(value);
  };
  const button = { ...G, ...TYPE.buttonSm, minHeight: 48, borderRadius: RADIUS.chip, cursor: "pointer", flex: 1 };
  return (
    <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: SPACE[12] }}>
      <p style={{ ...G, ...TYPE.support, color: T.inkMid, margin: 0 }}>{EXPLAIN}</p>
      <label style={{ ...G, ...TYPE.support, color: T.ink, display: "flex", flexDirection: "column", gap: SPACE[8] }}>
        {PASSWORD_PROMPT_LABEL}
        <input ref={inputRef} type="password" autoComplete="current-password" value={value} onChange={(e) => setValue(e.target.value)}
          aria-invalid={incorrect || undefined}
          style={{ ...G, fontSize: 16, minHeight: 48, padding: "0 13px", border: `1.5px solid ${incorrect ? T.red : T.border}`, borderRadius: RADIUS.chip, color: T.ink, background: T.bg, boxSizing: "border-box", width: "100%" }} />
      </label>
      {incorrect && <p role="alert" style={{ ...G, ...TYPE.support, color: T.red, margin: 0 }}>{WRONG_PASSWORD}</p>}
      <div style={{ display: "flex", gap: SPACE[8] }}>
        <button type="button" onClick={onCancel} style={{ ...button, background: "none", border: `1px solid ${T.border}`, color: T.ink }}>Cancelar</button>
        <button type="submit" disabled={!value} style={{ ...button, background: value ? T.ink : T.inkFaint, border: "none", color: T.surface, cursor: value ? "pointer" : "not-allowed" }}>Confirmar</button>
      </div>
    </form>
  );
}
