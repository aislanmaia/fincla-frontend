import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, Check, ChevronDown } from "lucide-react";
import { T } from "../../tokens";
import { G } from "../../typography";
import { LocaleDatePicker } from "../../components/LocaleDatePicker.jsx";
import { APP_UI_LOCALE } from "../../appLocale.js";
import { todayLocalYmd } from "../../data/transactionsAdapter.js";
import {
  DASHBOARD_PERIOD_PRESETS,
  normalizeCustomRange,
} from "./dashboardDateRange.js";
import {
  formatPeriodBadge,
  formatPeriodDates,
  periodFooterText,
  periodLabelFor,
  presetDisplayRange,
  selectionForRange,
  shiftPeriod,
} from "./dashboardPeriodNav.js";

const PRESET_LIST = DASHBOARD_PERIOD_PRESETS.filter((p) => p.id !== "personalizado");

// Medidas da prancha final/seletor-de-periodo e das final/visao-geral-*.
const BLUE_TEXT = "#1D4ED8";
const CONTROL_W = 250;
const POPOVER_W = 340;

/** Seta ‹ ou › ao lado do selo. 40 px no computador, 44 px no celular. */
function ArrowButton({ label, glyph, disabled, size, onClick }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      style={{
        ...G,
        flex: "none",
        width: size,
        height: size,
        padding: 0,
        border: `1px solid ${T.border}`,
        borderRadius: 10,
        background: T.surface,
        font: "600 18px Geist, system-ui, sans-serif",
        color: T.inkMid,
        opacity: disabled ? 0.35 : 1,
        cursor: disabled ? "default" : "pointer",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      {glyph}
    </button>
  );
}

/**
 * Gatilho único + menu com abas Predefinido | Personalizado.
 */
export function DashboardPeriodSelector({
  isMobile,
  presetId,
  onPresetChange,
  customStart,
  customEnd,
  onCustomDatesChange,
  compact = false,
  /** Setas ‹ › ao lado do selo (a Visão Geral liga; o relatório do consultor não). */
  showArrows = false,
  /** "Hoje" (YYYY-MM-DD, data local). Só os testes passam. */
  todayYmd,
}) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [menuTab, setMenuTab] = useState("predefinido");
  const wrapRef = useRef(null);
  const panelRootRef = useRef(null);
  const [popoverPos, setPopoverPos] = useState({ top: 0, left: 0, width: POPOVER_W, above: false });

  const maxYmd = todayYmd ?? todayLocalYmd();
  // O que a pessoa vê: o intervalo cortado em hoje. A janela de DADOS do atalho continua a de
  // `rangeForDashboardPreset` (o ritmo precisa do mês inteiro); isto é só o selo e as setas.
  const applied =
    presetId === "personalizado"
      ? normalizeCustomRange(customStart, customEnd) ?? presetDisplayRange("este_mes", maxYmd)
      : presetDisplayRange(presetId, maxYmd);

  const rangeBadge = formatPeriodBadge(applied, maxYmd);
  const titleLine = periodLabelFor(presetId, applied, maxYmd);
  const nextRange = shiftPeriod(applied, 1, maxYmd);

  const goToPeriod = (dir) => {
    const next = shiftPeriod(applied, dir, maxYmd);
    if (!next) return;
    const sel = selectionForRange(next, maxYmd);
    onPresetChange(sel.presetId);
    onCustomDatesChange({ start: sel.start, end: sel.end });
    setPanelOpen(false);
  };

  useEffect(() => {
    if (!panelOpen) return;
    setMenuTab(presetId === "personalizado" ? "personalizado" : "predefinido");
  }, [panelOpen, presetId]);

  const updatePopoverPos = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const w = Math.min(POPOVER_W, window.innerWidth - 24);
    const edge = 12;
    const gap = 10;
    const panelHeight = panelRootRef.current?.getBoundingClientRect().height
      || (menuTab === "personalizado" ? 520 : 420);
    const belowTop = r.bottom + gap;
    const roomBelow = window.innerHeight - edge - belowTop;
    const roomAbove = r.top - gap - edge;
    const maxTop = Math.max(edge, window.innerHeight - panelHeight - edge);
    const preferredTop = panelHeight <= roomBelow
      ? belowTop
      : panelHeight <= roomAbove
        ? r.top - gap - panelHeight
        : roomBelow >= roomAbove
          ? belowTop
          : r.top - gap - panelHeight;
    const top = Math.max(edge, Math.min(preferredTop, maxTop));
    const left = Math.max(edge, Math.min(r.left, window.innerWidth - w - edge));
    setPopoverPos({ top, left, width: w, above: top < r.top });
  }, [menuTab]);

  useLayoutEffect(() => {
    if (!panelOpen || isMobile) return;
    updatePopoverPos();
  }, [panelOpen, isMobile, updatePopoverPos]);

  useEffect(() => {
    if (!panelOpen) return;
    const fn = () => {
      if (!isMobile) updatePopoverPos();
    };
    window.addEventListener("resize", fn);
    window.addEventListener("scroll", fn, true);
    return () => {
      window.removeEventListener("resize", fn);
      window.removeEventListener("scroll", fn, true);
    };
  }, [panelOpen, isMobile, updatePopoverPos]);

  useEffect(() => {
    if (!panelOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") setPanelOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panelOpen]);

  useEffect(() => {
    if (!panelOpen) return;
    const onDoc = (e) => {
      const t = e.target;
      if (t && typeof t.closest === "function") {
        if (t.closest("[data-fincla-locale-calendar-popover]")) return;
      }
      if (wrapRef.current?.contains(e.target)) return;
      if (panelRootRef.current?.contains(e.target)) return;
      setPanelOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("touchstart", onDoc, { passive: true });
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("touchstart", onDoc);
    };
  }, [panelOpen]);

  const applyPreset = (id) => {
    onPresetChange(id);
    const r = presetDisplayRange(id, maxYmd);
    onCustomDatesChange({ start: r.start, end: r.end });
    setPanelOpen(false);
  };

  const rowMinH = isMobile ? 44 : 40;

  const presetRows = PRESET_LIST.map((p) => {
    const selected = presetId === p.id;
    const range = presetDisplayRange(p.id, maxYmd);
    // Só "Este mês" diz o estado na linha (como na prancha); os demais mostram as datas.
    const dates =
      p.id === "este_mes" ? formatPeriodBadge(range, maxYmd) : formatPeriodDates(range, maxYmd);
    return (
      <button
        key={p.id}
        type="button"
        role="menuitemradio"
        aria-checked={selected}
        onClick={() => applyPreset(p.id)}
        style={{
          ...G,
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: 10,
          minHeight: rowMinH,
          padding: "0 10px",
          margin: 0,
          border: "none",
          borderRadius: 8,
          background: selected ? T.blueLight : "transparent",
          color: selected ? BLUE_TEXT : T.ink,
          fontSize: 14,
          fontWeight: selected ? 600 : 500,
          cursor: "pointer",
          textAlign: "left",
          WebkitTapHighlightColor: "transparent",
          transition: "background 0.15s ease, color 0.15s ease",
        }}
        onMouseEnter={(e) => {
          if (!selected) e.currentTarget.style.background = T.surfaceHov;
        }}
        onMouseLeave={(e) => {
          if (!selected) e.currentTarget.style.background = "transparent";
        }}
      >
        <span style={{ flex: 1, lineHeight: 1.35 }}>{p.label}</span>
        <span style={{ fontSize: 12, fontWeight: 400, color: selected ? BLUE_TEXT : T.inkGhost, whiteSpace: "nowrap" }}>
          {dates}
        </span>
        {selected ? (
          <Check size={16} strokeWidth={2.6} color={T.blue} style={{ flexShrink: 0 }} />
        ) : (
          <span style={{ width: 16, flexShrink: 0 }} aria-hidden />
        )}
      </button>
    );
  });

  const tabIds = {
    predefinido: "dash-period-tab-predefinido",
    personalizado: "dash-period-tab-personalizado",
  };
  const panelIds = {
    predefinido: "dash-period-panel-predefinido",
    personalizado: "dash-period-panel-personalizado",
  };

  const segmentedControl = (
    <div
      role="tablist"
      aria-label="Tipo de período"
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        background: T.grayLight,
        borderRadius: 10,
        padding: 3,
        flexShrink: 0,
      }}
    >
      {[
        { id: "predefinido", label: "Predefinido" },
        { id: "personalizado", label: "Personalizado" },
      ].map(({ id, label }) => {
        const active = menuTab === id;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            id={tabIds[id]}
            aria-selected={active}
            aria-controls={panelIds[id]}
            tabIndex={active ? 0 : -1}
            onClick={() => setMenuTab(id)}
            style={{
              ...G,
              height: isMobile ? 38 : 34,
              border: "none",
              borderRadius: 8,
              padding: 0,
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              background: active ? T.surface : "transparent",
              color: active ? T.ink : T.inkLight,
              boxShadow: active ? "0 1px 3px rgba(0,0,0,.12)" : "none",
              transition: "background 0.15s ease, color 0.15s ease, box-shadow 0.15s ease",
              WebkitTapHighlightColor: "transparent",
            }}
          >
            {label}
          </button>
        );
      })}
    </div>
  );

  const predefinidoPanel = (
    <div
      id={panelIds.predefinido}
      role="tabpanel"
      aria-labelledby={tabIds.predefinido}
      hidden={menuTab !== "predefinido"}
      style={{
        display: menuTab === "predefinido" ? "flex" : "none",
        flexDirection: "column",
        overflowY: "auto",
        WebkitOverflowScrolling: "touch",
      }}
    >
      <div role="menu" aria-label="Períodos" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {presetRows}
      </div>
    </div>
  );

  const personalizadoPanel = (
    <div
      id={panelIds.personalizado}
      role="tabpanel"
      aria-labelledby={tabIds.personalizado}
      hidden={menuTab !== "personalizado"}
      style={{
        display: menuTab === "personalizado" ? "flex" : "none",
        flexDirection: "column",
        gap: 8,
        overflowY: "auto",
        overflowX: "hidden",
        WebkitOverflowScrolling: "touch",
      }}
    >
      <p style={{ ...G, fontSize: 12, color: T.inkLight, lineHeight: 1.5, margin: "2px 2px 4px" }}>
        Defina o primeiro e o último dia. KPIs, ritmo e categorias usam esse intervalo.
      </p>
      <div>
        <div style={{ ...G, fontSize: 12, fontWeight: 600, color: T.inkLight, marginBottom: 4 }}>
          Data inicial
        </div>
        <LocaleDatePicker
          value={applied.start}
          onChange={(ymd) => {
            onPresetChange("personalizado");
            onCustomDatesChange({ start: ymd, end: applied.end });
          }}
          min="2000-01-01"
          max={applied.end <= maxYmd ? applied.end : maxYmd}
          locale={APP_UI_LOCALE}
          variant={isMobile ? "mobile" : "desktop"}
          popoverMode="expand"
        />
      </div>
      <div>
        <div style={{ ...G, fontSize: 12, fontWeight: 600, color: T.inkLight, marginBottom: 4 }}>
          Data final
        </div>
        <LocaleDatePicker
          value={applied.end}
          onChange={(ymd) => {
            onPresetChange("personalizado");
            onCustomDatesChange({ start: applied.start, end: ymd });
          }}
          min={applied.start}
          max={maxYmd}
          locale={APP_UI_LOCALE}
          variant={isMobile ? "mobile" : "desktop"}
          popoverMode="expand"
        />
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          paddingTop: 8,
          borderTop: `1px solid ${T.grayLight}`,
          fontSize: 12,
          color: T.inkMid,
        }}
      >
        <span data-testid="period-footer" style={G}>
          {periodFooterText(applied, maxYmd)}
        </span>
        <button
          type="button"
          onClick={() => setPanelOpen(false)}
          style={{
            ...G,
            height: 36,
            padding: "0 14px",
            border: "none",
            borderRadius: 9,
            background: T.ink,
            color: "#fff",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            WebkitTapHighlightColor: "transparent",
          }}
        >
          Aplicar
        </button>
      </div>
    </div>
  );

  const panelBody = (
    <>
      {segmentedControl}
      {predefinidoPanel}
      {personalizadoPanel}
    </>
  );

  const panelContent = isMobile ? (
    // A folha do celular é da #378/pacote 11: ela troca só este invólucro por `BottomSheet`
    // (título "Período", "Fechar", puxador); o conteúdo é `panelBody`, o mesmo do computador.
    <div
      ref={panelRootRef}
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 9600,
        maxHeight: "min(90dvh, 720px)",
        display: "flex",
        flexDirection: "column",
        gap: 8,
        background: T.surface,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        boxShadow: "0 -8px 40px rgba(15,15,13,0.18)",
        padding: "8px 16px max(16px, env(safe-area-inset-bottom, 0px))",
        overflowY: "auto",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{ width: 36, height: 5, borderRadius: 99, background: T.borderHov, alignSelf: "center", flexShrink: 0 }}
        aria-hidden
      />
      <div
        style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", margin: "0 -12px", flexShrink: 0 }}
      >
        <span />
        <div style={{ ...G, fontSize: 17, fontWeight: 600, color: T.ink }}>Período</div>
        <button
          type="button"
          onClick={() => setPanelOpen(false)}
          style={{
            ...G,
            justifySelf: "end",
            height: 44,
            padding: "0 12px",
            border: "none",
            background: "transparent",
            fontSize: 17,
            fontWeight: 500,
            color: T.ink,
            cursor: "pointer",
            WebkitTapHighlightColor: "transparent",
          }}
        >
          Fechar
        </button>
      </div>
      {panelBody}
    </div>
  ) : (
    <div
      ref={panelRootRef}
      className="fincla-popover"
      style={{
        position: "fixed",
        top: popoverPos.top,
        left: popoverPos.left,
        width: popoverPos.width,
        zIndex: 9600,
        boxSizing: "border-box",
        padding: 12,
        background: T.surface,
        border: `1px solid ${T.border}`,
        borderRadius: 14,
        boxShadow: "0 12px 32px rgba(15,15,13,.14)",
        display: "flex",
        flexDirection: "column",
        gap: 8,
        overflow: "hidden",
        transformOrigin: popoverPos.above ? "bottom left" : "top left",
        maxHeight: "calc(100dvh - 24px)",
      }}
    >
      {panelBody}
    </div>
  );

  const overlay = panelOpen
    ? createPortal(
        <div
          className={isMobile ? undefined : "fincla-popover-backdrop"}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9450,
            background: isMobile ? "rgba(15,15,13,0.45)" : "rgba(15,15,13,0.12)",
            backdropFilter: isMobile ? "blur(2px)" : "none",
          }}
          aria-hidden
          onClick={() => setPanelOpen(false)}
        />,
        document.body,
      )
    : null;

  const floatingPanel = panelOpen ? createPortal(panelContent, document.body) : null;

  const arrowSize = isMobile ? 44 : 40;
  const withArrows = showArrows && !compact;

  return (
    <div
      ref={wrapRef}
      style={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        gap: 6,
        width: isMobile ? "100%" : "auto",
        maxWidth: isMobile || !withArrows ? "100%" : undefined,
        flex: "none",
      }}
    >
      {withArrows ? (
        <ArrowButton label="Período anterior" glyph="‹" size={arrowSize} onClick={() => goToPeriod(-1)} />
      ) : null}
      <button
        type="button"
        aria-label={withArrows ? "Trocar período" : undefined}
        aria-expanded={panelOpen}
        aria-haspopup="dialog"
        onClick={() => setPanelOpen((o) => !o)}
        style={{
          ...G,
          display: "flex",
          alignItems: "center",
          gap: compact ? 8 : 10,
          flex: isMobile || !withArrows ? 1 : "none",
          // 250 px da prancha; cresce só o que o texto pedir ("em andamento" não pode ser cortado).
          width: isMobile || !withArrows ? undefined : "max-content",
          minWidth: isMobile || !withArrows ? 0 : CONTROL_W,
          minHeight: compact ? 32 : 48,
          padding: compact ? "4px 10px" : "6px 12px 6px 8px",
          borderRadius: compact ? 8 : 12,
          border: `1px solid ${T.border}`,
          background: T.surface,
          color: T.ink,
          boxSizing: "border-box",
          whiteSpace: "nowrap",
          cursor: "pointer",
          textAlign: "left",
          transition: "border-color 0.15s ease",
          WebkitTapHighlightColor: "transparent",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = T.borderHov;
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = T.border;
        }}
      >
        {compact ? (
          <Calendar size={14} color={T.inkMid} strokeWidth={2} aria-hidden />
        ) : (
          <span
            aria-hidden
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              background: T.grayLight,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <Calendar size={16} color={T.inkLight} strokeWidth={2} />
          </span>
        )}
        <span style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
          <b
            style={{
              display: "block",
              fontSize: compact ? 12 : 14,
              fontWeight: 600,
              lineHeight: 1.25,
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {titleLine}
          </b>
          {compact ? null : (
            <span
              data-testid="period-badge"
              style={{
                display: "block",
                fontSize: 12,
                color: T.inkGhost,
                lineHeight: 1.3,
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {rangeBadge}
            </span>
          )}
        </span>
        <ChevronDown
          size={compact ? 14 : 16}
          color={T.inkFaint}
          strokeWidth={2}
          style={{
            flexShrink: 0,
            transform: panelOpen ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.22s cubic-bezier(0.32, 0.72, 0, 1)",
          }}
        />
      </button>
      {withArrows ? (
        <ArrowButton
          label={nextRange ? "Próximo período" : "Próximo período (desligado: o período termina hoje)"}
          glyph="›"
          size={arrowSize}
          disabled={!nextRange}
          onClick={() => goToPeriod(1)}
        />
      ) : null}
      {overlay}
      {floatingPanel}
    </div>
  );
}
