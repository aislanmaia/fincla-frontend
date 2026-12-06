import { useRef } from "react";

import { CONTROL_H, SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { SegmentedControl } from "../../components/SegmentedControl.jsx";
import { PROFILE_TABS } from "../../routing/profileSettingsTabs.js";

export const profileTabDomId = (id) => `profile-tab-${id}`;
export const profilePanelDomId = (id) => `profile-panel-${id}`;

/**
 * Abas do Perfil: no computador, sublinhado como as abas do cartão (←/→/Home/End andam entre as abas); no celular, o
 * segmentado de 44 com as 4 abas sempre à vista. Trocar de aba é trocar de rota (`onSelect` navega).
 */
export function ProfileTabs({ tab, onSelect, isMobile = false }) {
  const refs = useRef({});
  if (isMobile) {
    return <SegmentedControl role="tablist" size="mobile" ariaLabel="Abas do perfil" value={tab} onChange={onSelect} options={PROFILE_TABS.map((t) => ({ value: t.id, label: t.label }))} />;
  }
  const move = (event) => {
    const last = PROFILE_TABS.length - 1;
    const at = PROFILE_TABS.findIndex((t) => t.id === tab);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: last }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = PROFILE_TABS[(to + PROFILE_TABS.length) % PROFILE_TABS.length].id;
    onSelect(next);
    refs.current[next]?.focus();
  };
  return (
    <div role="tablist" aria-label="Abas do perfil" onKeyDown={move} style={{ display: "flex", gap: SPACE[4], borderBottom: `1px solid ${T.border}` }}>
      {PROFILE_TABS.map(({ id, label }) => {
        const on = id === tab;
        return (
          <button key={id} id={profileTabDomId(id)} ref={(el) => { refs.current[id] = el; }} type="button" role="tab" aria-selected={on} aria-controls={profilePanelDomId(id)} tabIndex={on ? 0 : -1} onClick={() => onSelect(id)}
            style={{ ...(on ? TYPE.rowName : TYPE.tab), height: CONTROL_H.md, padding: `0 ${SPACE[14]}px`, background: "none", border: "none", borderBottom: `2px solid ${on ? T.ink : "transparent"}`, marginBottom: -1, color: on ? T.ink : T.inkLight, cursor: "pointer" }}>{/* tokens-ok: marginBottom -1 sobrepõe a linha da aba à borda do tablist */}
            {label}
          </button>
        );
      })}
    </div>
  );
}
