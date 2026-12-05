import React, { createContext, forwardRef, useContext, useState, useEffect, useRef } from "react";
import { CONTROL_H, RADIUS, SPACE, T, TOUCH_TARGET } from "../tokens";
import { G, S, NUM, TYPE } from "../typography";

/**
 * Transição de página — só opacity (evita quebrar position:fixed).
 *
 * `fill` faz este wrapper VIRAR uma coluna que ocupa a altura disponível e
 * pode encolher. Sem isso ele cresce com o conteúdo, e uma tela que quer ser
 * autocontida no viewport nunca consegue: a altura vaza por aqui.
 */
export function PageEnter({ children, fill = false, fillMin = false, instant = false }) {
  return (
    <div
      style={{
        animation: instant ? "none" : "fadeIn 0.18s ease backwards",
        ...(fill
          ? { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }
          : fillMin
            // Cresce até o que sobra na área de conteúdo (coluna flex, ver `mainScrollStyle`), que
            // continua rolando se a página passar dela. Não `minHeight: 100%`: com o aviso de acesso
            // em cima, 100% somado ao aviso fazia a tela rolar à toa.
            ? { flex: "1 0 auto", display: "flex", flexDirection: "column" }
            : null),
      }}
    >
      {children}
    </div>
  );
}

export function AnimBar({ pct, color, h = 4, delay = 0 }) {
  return (
    <div style={{ height: h, background: T.grayLight, borderRadius: 99, overflow: "hidden" }}>
      <div
        style={{
          height: "100%",
          width: `${Math.min(100, pct)}%`,
          background: color,
          borderRadius: 99,
          animation: `progressFill 0.9s cubic-bezier(0.16,1,0.3,1) ${delay}ms both`,
        }}
      />
    </div>
  );
}

/**
 * Número animado. `prefix` é OBRIGATÓRIO (#315): o padrão era `"R$\u00a0"`, e é o
 * mesmo padrão silencioso que os formatadores perderam no #310 — um valor em dólar
 * esquecido sem prefixo sairia em real. Quem chama passa o símbolo da moeda dos
 * valores (`""` para um número sem unidade). Esquecer é defeito de quem chama: no
 * teste lança; fora dele, loga e desenha travessão — nunca "R$".
 */
export function AnimNum({ value, prefix, style = {}, suffix = "" }) {
  const semPrefixo = prefix === undefined;
  if (semPrefixo) {
    const msg = "AnimNum: prefixo ausente — passe o símbolo da moeda dos valores (ver #315)";
    if (import.meta.env?.MODE === "test") throw new Error(msg);
    console.error(msg);
  }
  const target =
    typeof value === "number" ? value : parseFloat(String(value).replace(/[^0-9.,]/g, "").replace(",", ".")) || 0;
  const [display, setDisplay] = useState(target);
  /* Interpola do valor ANTERIOR até o novo, não de zero. `target * ease` com
     `ease` começando em 0 fazia todo número recomeçar do zero a cada mudança:
     marcar uma transação como paga piscava "R$ 0,00" nos três KPIs e contava
     de volta — lido como falha de dados, não como animação. A primeira
     renderização já nasce no alvo, porque não existe "anterior" para percorrer
     e uma contagem na abertura da tela é ruído, não informação. */
  /* Espelha o que está NA TELA, não o último alvo: se um trecho for
     interrompido no meio (o valor mudou de novo antes dos 700 ms), o próximo
     parte do número que a pessoa está vendo, e não de um salto. */
  const exibidoRef = useRef(target);
  useEffect(() => {
    const de = exibidoRef.current;
    if (de === target) return undefined;
    let start = null;
    let raf = 0;
    const dur = 700;
    const pintar = (v) => { exibidoRef.current = v; setDisplay(v); };
    const step = (ts) => {
      if (!start) start = ts;
      const p = Math.min((ts - start) / dur, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      if (p < 1) { pintar(de + (target - de) * ease); raf = requestAnimationFrame(step); }
      else pintar(target);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  const fmt = display.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (semPrefixo) return <span style={style}>—</span>;
  return (
    <span style={{ ...style, animation: "countUp 0.3s ease both" }}>
      {prefix}
      {fmt}
      {suffix}
    </span>
  );
}

export function InfoTip({ text, width = 220 }) {
  const [show, setShow] = useState(false);
  return (
    <span style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
      <span
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 14,
          height: 14,
          borderRadius: 9999,
          background: T.grayLight,
          color: T.inkMid,
          fontSize: 11,
          fontWeight: 700,
          cursor: "default",
          userSelect: "none",
          fontFamily: "system-ui",
          flexShrink: 0,
        }}
      >
        ⓘ
      </span>
      {show && (
        <div
          style={{
            position: "absolute",
            bottom: "calc(100% + 6px)",
            left: "50%",
            transform: "translateX(-50%)",
            width,
            background: T.ink,
            color: "#fff",
            borderRadius: 9,
            padding: "9px 12px",
            fontSize: 11,
            lineHeight: 1.55,
            fontFamily: "'Geist', sans-serif",
            boxShadow: "0 4px 16px rgba(0,0,0,0.18)",
            zIndex: 999,
            pointerEvents: "none",
            whiteSpace: "pre-wrap",
          }}
        >
          {text}
          <div
            style={{
              position: "absolute",
              top: "100%",
              left: "50%",
              transform: "translateX(-50%)",
              width: 0,
              height: 0,
              borderLeft: "5px solid transparent",
              borderRight: "5px solid transparent",
              borderTop: `5px solid ${T.ink}`,
            }}
          />
        </div>
      )}
    </span>
  );
}

export function Card({ children, style = {}, onClick, as: Element = "div", ...rest }) {
  return (
    <Element
      {...rest}
      onClick={onClick}
      style={{
        background: T.surface,
        borderRadius: 14,
        border: `1px solid ${T.border}`,
        boxShadow: T.sm,
        ...style,
      }}
      onMouseEnter={(e) => {
        if (onClick) {
          e.currentTarget.style.boxShadow = T.md;
          e.currentTarget.style.transform = "translateY(-1px)";
        }
      }}
      onMouseLeave={(e) => {
        if (onClick) {
          e.currentTarget.style.boxShadow = T.sm;
          e.currentTarget.style.transform = "";
        }
      }}
    >
      {children}
    </Element>
  );
}

/** `variant="verdict"`: selo de veredito (`TYPE.verdict` 11/700, pad 2 8). Sem a prop nada muda. */
export function Badge({ children, color, bg, variant }) {
  const verdict = variant === "verdict";
  return (
    <span
      style={{
        ...G,
        ...NUM,
        fontSize: 11,
        fontWeight: 600,
        ...(verdict ? TYPE.verdict : null),
        color: color || T.inkMid,
        background: bg || T.grayLight,
        padding: verdict ? `${SPACE[2]}px ${SPACE[8]}px` : "2px 7px",
        borderRadius: 9999,
        whiteSpace: "nowrap",
        letterSpacing: "0.02em",
      }}
    >
      {children}
    </span>
  );
}

export function Breadcrumb({ label }) {
  return (
    <div className="fincla-breadcrumb" style={{ ...G, fontSize: 11, fontWeight: 500, color: T.inkLight, marginBottom: 6, letterSpacing: "0.02em" }}>
      {label}
    </div>
  );
}

export function PageTitle({ sans, serif: serifWord }) {
  return (
    <h1 style={{ margin: 0, lineHeight: 1.1, display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: 7 }}>
      <span className="fincla-pt-sans" style={{ ...G, fontSize: 30, fontWeight: 800, color: T.ink, letterSpacing: "-0.025em" }}>{sans}</span>
      {serifWord && <>{" "}<span className="fincla-pt-serif" style={{ ...S, fontSize: 32, color: T.ink }}>{serifWord}</span></>}
    </h1>
  );
}

export function SectionDiv({ label, count, total, color = T.inkMid }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "20px 0 10px" }}>
      <div style={{ width: 18, height: 2, background: color, borderRadius: 99, flexShrink: 0 }} />
      <span style={{ ...G, fontSize: 11, fontWeight: 700, color, textTransform: "uppercase", letterSpacing: "0.09em" }}>
        {label}
      </span>
      {count && <span style={{ ...G, fontSize: 11, color: T.inkLight, fontWeight: 400 }}>{count}</span>}
      {total && (
        <span style={{ ...G, ...NUM, fontSize: 12, fontWeight: 700, color, marginLeft: "auto" }}>{total}</span>
      )}
    </div>
  );
}

/** `animate={false}`: o preenchimento aparece pronto, sem crescer (SPEC §2.M, T130). */
export function ProgBar({ pct, color, h = 3, delay = 0, animate = true }) {
  return (
    <div style={{ width: "100%", height: h, background: T.grayLight, borderRadius: 99, overflow: "hidden" }}>
      <div
        style={{
          width: `${Math.min(100, Math.max(0, pct))}%`,
          height: "100%",
          background: color,
          borderRadius: 99,
          animation: animate ? `progressFill 0.85s cubic-bezier(0.16,1,0.3,1) ${delay}ms both` : undefined,
        }}
      />
    </div>
  );
}

export function CollapsibleSection({ open, children }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateRows: open ? "1fr" : "0fr",
        transition: "grid-template-rows 0.22s cubic-bezier(0.4,0,0.2,1)",
        overflow: "hidden",
      }}
    >
      {/*
        `visibility: hidden` + `pointer-events: none` quando fechado garantem
        que tecnologias assistivas (screen readers, Playwright hit-test) não
        enxerguem os filhos clippedos. Caso contrário, o filho conserva
        bounding-box "visível" e gera cliques fantasmas em coordenadas onde
        o usuário NÃO consegue interagir.
      */}
      <div
        style={{
          minHeight: 0,
          visibility: open ? "visible" : "hidden",
          pointerEvents: open ? "auto" : "none",
        }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Alvos de toque (celular): dentro de `<TouchTargets on>`, `Btn` e `Select` têm pelo menos
 * `TOUCH_TARGET` de altura. A tela que quer isso (as conciliações, QA F2 BUG-01) envolve o conteúdo
 * no celular; fora dela, e no computador, nada muda. Controles próprios leem `useTouchTarget()`.
 */
const TouchTargetContext = createContext(false);

export function TouchTargets({ on = false, children }) {
  return <TouchTargetContext.Provider value={Boolean(on)}>{children}</TouchTargetContext.Provider>;
}

/** O estilo de altura de um alvo de toque quando a tela pede (`<TouchTargets on>`); senão, nada. */
export function useTouchTarget() {
  return useContext(TouchTargetContext) ? { minHeight: TOUCH_TARGET } : null;
}

/** `:focus-visible` (teclado) sem quebrar onde o seletor não existe. */
const focusVisible = (el) => {
  try { return el.matches(":focus-visible"); } catch { return true; }
};

/** `Btn size`: altura, texto e raio por tamanho (T133). Sem `size` o botão é o de sempre. */
const BTN_SIZES = {
  sm: { height: CONTROL_H.sm, type: TYPE.buttonSm, radius: RADIUS.controlSm },
  md: { height: CONTROL_H.md, type: TYPE.button, radius: RADIUS.control },
  lg: { height: CONTROL_H.lg, type: TYPE.button, radius: RADIUS.control },
  xl: { height: CONTROL_H.xl, type: TYPE.buttonMobile, radius: RADIUS.chip },
  cta: { height: CONTROL_H.cta, type: TYPE.buttonLg, radius: RADIUS.chip },
};

// `ref` chega ao <button> (foco movido pela tela, ex.: o "Alterar" de uma linha da conciliação).
export const Btn = forwardRef(function BtnView({ children, variant = "outline", color = T.ink, size, onClick, full, small, disabled = false, type = "button", style, ...buttonProps }, ref) {
  const touchedRef = useRef(false);
  const touchTarget = useTouchTarget();
  const styles = {
    dark: { bg: T.ink, txt: "#fff", brd: T.ink },
    blue: { bg: T.blue, txt: "#fff", brd: T.blue },
    green: { bg: T.green, txt: "#fff", brd: T.green },
    red: { bg: T.red, txt: "#fff", brd: T.red },
    purple: { bg: T.purple, txt: "#fff", brd: T.purple },
    outGray: { bg: "transparent", txt: T.inkMid, brd: T.border },
    outPurp: { bg: "transparent", txt: T.purple, brd: T.purple },
    outRed: { bg: "transparent", txt: T.red, brd: T.red },
    outAmber: { bg: T.amberLight, txt: T.amber, brd: T.amber },
    ghost: { bg: "transparent", txt: T.inkMid, brd: "transparent" },
    // Botão claro dos Cartões: hover troca fundo e borda (sem opacidade); só o pressionado escurece.
    secondary: { bg: T.surface, txt: T.ink, brd: T.border },
  };
  const s = styles[variant] || styles.outGray;
  const secondary = variant === "secondary";
  const sz = BTN_SIZES[size];
  const ring = secondary || Boolean(sz);
  return (
    <button
      ref={ref}
      {...buttonProps}
      type={type}
      disabled={disabled}
      onClick={onClick}
      style={{
        ...G,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        padding: sz ? `0 ${SPACE[16]}px` : small ? "5px 10px" : "8px 14px",
        borderRadius: sz ? sz.radius : 9,
        border: `${secondary ? 1 : 1.5}px solid ${s.brd}`,
        background: s.bg,
        color: s.txt,
        fontSize: small ? 11 : 12,
        fontWeight: 600,
        ...(sz ? { ...sz.type, height: sz.height, boxSizing: "border-box" } : null),
        cursor: disabled ? "not-allowed" : "pointer",
        whiteSpace: "nowrap",
        width: full ? "100%" : undefined,
        transition: "opacity 0.15s",
        opacity: disabled ? 0.48 : 1,
        ...touchTarget,
        ...style,
      }}
      onMouseEnter={(e) => {
        if (disabled) return;
        // Depois de um toque o navegador emula um mouseenter: ignora só esse (o mouse real volta a ter hover).
        if (touchedRef.current) { touchedRef.current = false; return; }
        if (secondary) { e.currentTarget.style.background = T.surfaceHov; e.currentTarget.style.borderColor = T.borderHov; }
        else e.currentTarget.style.opacity = "0.82";
      }}
      onMouseLeave={(e) => {
        if (disabled) return;
        if (secondary) { e.currentTarget.style.background = s.bg; e.currentTarget.style.borderColor = s.brd; }
        e.currentTarget.style.opacity = "1";
      }}
      // Pressionado (:active) opacidade .82 em todas as variantes, por eventos de ponteiro (mouse, toque e caneta).
      onPointerDown={(e) => { buttonProps.onPointerDown?.(e); touchedRef.current = e.pointerType === "touch"; if (!disabled) e.currentTarget.style.opacity = "0.82"; }}
      onPointerUp={(e) => {
        buttonProps.onPointerUp?.(e);
        if (disabled) return;
        const el = e.currentTarget;
        if (e.pointerType === "touch") {
          // Toque não tem hover: o navegador emula um depois do toque e ele ficaria preso. Limpa fundo, borda e opacidade.
          if (secondary) { el.style.background = s.bg; el.style.borderColor = s.brd; }
          el.style.opacity = "1";
          return;
        }
        // Soltou sobre o botão com o mouse: as de hover por opacidade seguem em .82 até o mouse sair; a secondary volta a 1.
        el.style.opacity = secondary ? "1" : "0.82";
      }}
      onPointerCancel={(e) => { buttonProps.onPointerCancel?.(e); if (!disabled) e.currentTarget.style.opacity = "1"; }}
      onPointerLeave={(e) => { buttonProps.onPointerLeave?.(e); if (!disabled) e.currentTarget.style.opacity = "1"; }}
      // Anel de foco da SPEC (§2 Convenções) só nas variantes e tamanhos novos, e só por teclado (:focus-visible).
      onFocus={(e) => { buttonProps.onFocus?.(e); if (ring && focusVisible(e.currentTarget)) { e.currentTarget.style.outline = `2px solid ${T.blue}`; e.currentTarget.style.outlineOffset = "2px"; } }}
      onBlur={(e) => { buttonProps.onBlur?.(e); if (ring) { e.currentTarget.style.outline = ""; e.currentTarget.style.outlineOffset = ""; } }}
    >
      {children}
    </button>
  );
});

export function Select({ children, style, disabled = false, ...selectProps }) {
  const touchTarget = useTouchTarget();
  return <select
    {...selectProps}
    disabled={disabled}
    style={{
      ...G,
      border: `1px solid ${T.border}`,
      borderRadius: 9,
      background: T.surface,
      color: T.ink,
      padding: "8px 10px",
      fontSize: 12,
      cursor: disabled ? "not-allowed" : "pointer",
      opacity: disabled ? 0.48 : 1,
      ...touchTarget,
      ...style,
    }}
  >{children}</select>;
}
