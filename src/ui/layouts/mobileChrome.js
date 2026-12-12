import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";

/**
 * O que uma tela pode pedir ao topo e à barra de baixo do celular:
 * - `selection`: modo de seleção ("Cancelar · N selecionados · Concluir" no topo e as ações da
 *   seleção no lugar da barra de baixo): `{ count, onCancel, onDone, actions }`;
 * - `menu`: as ações do "⋯" de uma tela de dentro: `[{ key, label, onRun, danger?, disabled?, reason? }]` (`disabled` apaga o item e `reason` vira a segunda linha);
 * - `top`: o título do centro, o "voltar" e a ação da direita da tela (`{ title, back: { label, run }, action: { label, to | run } }`), que valem mais que os da rota;
 * - `scroller`: o elemento em que a tela rola (a lista), no lugar do `main` do shell.
 * A tela registra com os hooks abaixo e o registro some quando ela sai.
 */
export const MobileChromeContext = createContext(null);

/** O estado vive em quem desenha o topo e a barra de baixo (o `App`); as telas só o alimentam pelos hooks. */
export function useMobileChromeStore() {
  const [selection, setSelection] = useState(null);
  const [menu, setMenu] = useState(null);
  const [top, setTop] = useState(null);
  const [scroller, setScroller] = useState(null);
  const api = useMemo(() => ({ setSelection, setMenu, setTop, setScroller }), []);
  return { selection, menu, top, scroller, api };
}

/** Registra o modo de seleção enquanto `selection` não for `null`. Sem o provider, não faz nada. */
export function useMobileSelection(selection) {
  const ctx = useContext(MobileChromeContext);
  const setSelection = ctx?.setSelection;
  // Os callbacks mudam a cada render; o contexto só precisa ser reescrito quando a contagem muda.
  const latest = useRef(selection);
  latest.current = selection;
  const count = selection?.count ?? 0;
  // `allowEmpty` (Cartões): o modo já vale com 0 marcados (EC.17); sem ele, só com algo marcado (Transações).
  const active = Boolean(selection) && (count > 0 || Boolean(selection.allowEmpty));
  useEffect(() => {
    if (!setSelection) return undefined;
    if (!active) { setSelection(null); return undefined; }
    setSelection({
      count,
      onCancel: () => latest.current?.onCancel?.(),
      onDone: () => latest.current?.onDone?.(),
      actions: (latest.current?.actions ?? []).map((a, i) => ({ ...a, onRun: () => latest.current?.actions?.[i]?.onRun?.() })),
    });
    return () => setSelection(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setSelection, active, count, (selection?.actions ?? []).map((a) => a.key).join("|")]);
}

/** Registra as ações do "⋯" de uma tela de dentro. */
export function useMobileMenu(actions) {
  const ctx = useContext(MobileChromeContext);
  const setMenu = ctx?.setMenu;
  const latest = useRef(actions);
  latest.current = actions;
  const key = (actions ?? []).map((a) => `${a.key}:${a.label}:${a.checked ? 1 : 0}:${a.divider ? 1 : 0}:${a.sectionLabel ?? ""}:${a.disabled ? 1 : 0}:${a.reason ?? ""}`).join("|");
  useEffect(() => {
    if (!setMenu) return undefined;
    if (!key) { setMenu(null); return undefined; }
    setMenu((latest.current ?? []).map((a, i) => ({ ...a, onRun: () => latest.current?.[i]?.onRun?.() })));
    return () => setMenu(null);
  }, [setMenu, key]);
}

/**
 * Registra o "⋯" com o menu de seções do cartão (o mesmo `CardContextMenu` do "⋯" da tela). `spec` = `{ sections, card, menuLabel, tabLabel,
 * onSelect(id), onOpenSettings }` ou `null`; os callbacks são lidos sempre do último render.
 */
export function useMobileMenuSpec(spec) {
  const setMenu = useContext(MobileChromeContext)?.setMenu;
  const latest = useRef(spec);
  latest.current = spec;
  const key = spec ? `${spec.menuLabel}|${spec.card?.id ?? ""}|${JSON.stringify(spec.sections)}` : "";
  useEffect(() => {
    if (!setMenu) return undefined;
    if (!key) { setMenu(null); return undefined; }
    const s = latest.current;
    setMenu({ sections: s.sections, card: s.card, menuLabel: s.menuLabel, tabLabel: s.tabLabel, onSelect: (id) => latest.current?.onSelect?.(id), onOpenSettings: () => latest.current?.onOpenSettings?.() });
    return () => setMenu(null);
  }, [setMenu, key]);
}

/** `true` quando o shell do celular (App) está desenhando a seleção; sem ele (testes de tela isolada) a tela mantém a dela. */
export function useHasMobileChrome() {
  return Boolean(useContext(MobileChromeContext));
}

/**
 * Registra o título do centro e o "voltar" da tela de dentro. O `run` é a MESMA função do voltar da página:
 * o topo e o deslizar da borda levam ao mesmo destino que ela.
 */
export function useMobileTop(top) {
  const setTop = useContext(MobileChromeContext)?.setTop;
  const latest = useRef(top);
  latest.current = top;
  const title = top?.title ?? null;
  const label = top?.back?.label ?? null;
  // Voltar sem rótulo (só "‹") vale quando a tela dá o próprio `run`; `back: null` deixa o voltar da rota.
  const hasBack = Boolean(label) || (top?.back != null && typeof top.back.run === "function");
  const action = top?.action ?? null;
  const actionLabel = action?.label ?? null;
  const actionTo = action?.to ?? null;
  const actionSearch = action?.search ? JSON.stringify(action.search) : "";
  const actionHasRun = typeof action?.run === "function";
  const swatch = top?.swatch ?? null;
  const titleLast4 = top?.titleLast4 ?? null;
  const menuWidth = top?.menuWidth ?? null;
  useEffect(() => {
    if (!setTop) return undefined;
    setTop({
      title,
      back: hasBack ? { label: label ?? "", run: () => latest.current?.back?.run?.() } : null,
      ...(actionLabel ? { action: {
        label: actionLabel,
        ...(actionTo ? { to: actionTo } : null),
        ...(actionSearch ? { search: latest.current.action.search } : null),
        ...(actionHasRun ? { run: () => latest.current?.action?.run?.() } : null),
      } } : null),
      ...(swatch ? { swatch } : null),
      ...(titleLast4 ? { titleLast4 } : null),
      ...(menuWidth ? { menuWidth } : null),
    });
    return () => setTop(null);
  }, [setTop, title, label, hasBack, actionLabel, actionTo, actionSearch, actionHasRun, swatch, titleLast4, menuWidth]);
}

/**
 * Registra o elemento em que a tela rola (a lista); o topo observa este no lugar do `main`. Confere a cada render:
 * a lista pode montar depois da tela (carregando).
 */
export function useMobileScroller(ref) {
  const setScroller = useContext(MobileChromeContext)?.setScroller;
  const registered = useRef(null);
  useEffect(() => {
    if (!setScroller) return;
    const el = ref.current ?? null;
    if (el !== registered.current) { registered.current = el; setScroller(el); }
  });
  useEffect(() => {
    if (!setScroller) return undefined;
    return () => { registered.current = null; setScroller(null); };
  }, [setScroller]);
}

/** O que o topo mostra: título e voltar da tela (se registrou) por cima dos da rota. `goTo({ to, search })` navega. */
export function resolveMobileTop(config, top, goTo) {
  const back = top?.back ?? (config.back ? { label: config.back.label, run: () => goTo(config.back) } : null);
  const rawAction = top?.action ?? config.action;
  const action = rawAction && !rawAction.run && rawAction.to ? { ...rawAction, run: () => goTo(rawAction) } : rawAction;
  return { ...config, title: top?.title ?? config.title, back, ...(action ? { action } : null), ...(top?.swatch ? { swatch: top.swatch } : null), ...(top?.titleLast4 ? { titleLast4: top.titleLast4 } : null), ...(top?.menuWidth ? { menuWidth: top.menuWidth } : null) };
}
