import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

/**
 * O desenho mínimo para o "⋯" da aba (MC.07, MN.01–MN.03): a moldura desenha o botão e o menu; cada aba REGISTRA o que o menu
 * mostra e o que acontece ao escolher. A aba chama `useCardTabMenu(tab, { sections, onSelect })` com as seções de
 * `invoiceMenuItems` / `ledgerMenuItems` / `commitmentsMenuItems` e uma função que recebe o item escolhido (`item.id`).
 * A moldura só lê o registro da aba que está aberta; ao sair da aba o registro some (o botão fica sem itens, não com os da outra).
 */
export const CardTabMenuContext = createContext(null);

/** Estado do registro, para a moldura: `menu` = { tab, sections, onSelect } ou `null`; `api` vai no provedor. */
export function useCardTabMenuHost() {
  const [menu, setMenu] = useState(null);
  const api = useMemo(() => ({
    set: (value) => setMenu(value),
    clear: (tab) => setMenu((current) => (current && current.tab !== tab ? current : null)),
  }), []);
  return { menu, api };
}

export function useCardTabMenu(tab, { sections, onSelect }) {
  const host = useContext(CardTabMenuContext);
  const handler = useRef(onSelect);
  handler.current = onSelect;
  const stable = useCallback((item) => handler.current?.(item), []);
  const signature = JSON.stringify(sections ?? null);
  useEffect(() => {
    if (!host || !sections) return undefined;
    host.set({ tab, sections: JSON.parse(signature), onSelect: stable });
    return () => host.clear(tab);
  }, [host, tab, signature, stable]);
}
