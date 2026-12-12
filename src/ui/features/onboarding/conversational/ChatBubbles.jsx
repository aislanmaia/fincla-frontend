import React from "react";
import { T } from "../../../tokens";
import { G } from "../../../typography";

/** Animação de entrada: fade + subida de 6px (220ms). Só transform/opacity. */
export const BUBBLE_CSS = `
@keyframes fincla-ob-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.fincla-ob-in{animation:fincla-ob-in 220ms ease-out both}
@media (prefers-reduced-motion: reduce){.fincla-ob-in{animation:none}}
`;

/** Dica dentro do balão da Ana: numa linha própria, menor e em cinza (a pergunta é o que importa). */
export function Hint({ children }) {
  return <span style={{ display: "block", marginTop: 4, fontSize: "var(--ob-fs-hint, 13px)", fontWeight: 400, lineHeight: 1.45, color: T.inkMid }}>{children}</span>;
}

/** Palavra-chave em destaque na fala da Ana (peso 600; o resto da fala fica em peso normal). */
export function Em({ children }) {
  return <strong style={{ fontWeight: 600, color: T.ink }}>{children}</strong>;
}

/** Balão da Ana: fundo claro, borda, raio 16 com o canto superior esquerdo 4. Peso normal; destaques com <Em>. */
export function AnaBubble({ children, style, ...rest }) {
  return (
    <div className="fincla-ob-in" style={{ display: "flex", justifyContent: "flex-start" }}>
      <style>{BUBBLE_CSS}</style>
      <div
        {...rest}
        style={{
          ...G,
          maxWidth: "88%",
          padding: "var(--ob-pad-bubble, 12px 14px)",
          background: T.surface,
          border: `1px solid ${T.border}`,
          borderRadius: "4px 16px 16px 16px",
          color: "#1F2937",
          fontSize: "var(--ob-fs-bubble, 15px)",
          fontWeight: 400,
          lineHeight: 1.45,
          ...style,
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** Resposta do usuário: alinhada à direita, canto inferior direito 4. */
export function UserBubble({ children, style, ...rest }) {
  return (
    <div className="fincla-ob-in" style={{ display: "flex", justifyContent: "flex-end" }}>
      <style>{BUBBLE_CSS}</style>
      <div
        {...rest}
        style={{
          ...G,
          maxWidth: "88%",
          padding: "10px 14px",
          background: T.blue,
          color: "#fff",
          borderRadius: "16px 16px 4px 16px",
          fontSize: 15,
          lineHeight: 1.45,
          ...style,
        }}
      >
        {children}
      </div>
    </div>
  );
}
