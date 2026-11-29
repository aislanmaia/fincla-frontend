import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";

/**
 * O que uma tela pode pedir ao topo e à barra de baixo do celular:
 * - `selection`: modo de seleção ("Cancelar · N selecionados · Concluir" no topo e as ações da
 *   seleção no lugar da barra de baixo): `{ count, onCancel, onDone, actions }`;
 * - `menu`: as ações do "⋯" de uma tela de dentro: `[{ key, label, onRun }]`.
 * A tela registra com os hooks abaixo e o registro some quando ela sai.
 */
export const MobileChromeContext = createContext(null);

/** O estado vive em quem desenha o topo e a barra de baixo (o `App`); as telas só o alimentam pelos hooks. */
export function useMobileChromeStore() {
  const [selection, setSelection] = useState(null);
  const [menu, setMenu] = useState(null);
  const api = useMemo(() => ({ setSelection, setMenu }), []);
  return { selection, menu, api };
}

/** Registra o modo de seleção enquanto `selection` não for `null`. Sem o provider, não faz nada. */
export function useMobileSelection(selection) {
  const ctx = useContext(MobileChromeContext);
  const setSelection = ctx?.setSelection;
  // Os callbacks mudam a cada render; o contexto só precisa ser reescrito quando a contagem muda.
  const latest = useRef(selection);
  latest.current = selection;
  const count = selection?.count ?? 0;
  const active = Boolean(selection) && count > 0;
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
  const key = (actions ?? []).map((a) => `${a.key}:${a.label}`).join("|");
  useEffect(() => {
    if (!setMenu) return undefined;
    if (!key) { setMenu(null); return undefined; }
    setMenu((latest.current ?? []).map((a, i) => ({ ...a, onRun: () => latest.current?.[i]?.onRun?.() })));
    return () => setMenu(null);
  }, [setMenu, key]);
}

/** `true` quando o shell do celular (App) está desenhando a seleção; sem ele (testes de tela isolada) a tela mantém a dela. */
export function useHasMobileChrome() {
  return Boolean(useContext(MobileChromeContext));
}
