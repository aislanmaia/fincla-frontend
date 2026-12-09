import { T } from "../../tokens";
import { G } from "../../typography";

/** Cartão e cabeçalho de seção do Perfil (compartilhados entre ConfiguracoesPage e os blocos de settings). */
export function SectionCard({ children, style = {} }) {
  return (
    <div style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:16, overflow:"hidden", width:"100%", ...style }}>
      {children}
    </div>
  );
}

export function SectionHeader({ icon, title, sub }) {
  return (
    <div style={{ padding:"20px 24px 14px", borderBottom:`1px solid ${T.border}`, display:"flex", alignItems:"center", gap:12 }}>
      <div style={{ width:36, height:36, borderRadius:10, background:T.blueLight, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
        {icon}
      </div>
      <div>
        <h2 style={{ ...G, fontSize:16, fontWeight:800, color:T.ink, margin:0 }}>{title}</h2>
        {sub && <div style={{ ...G, fontSize:12, color:T.inkMid, marginTop:2 }}>{sub}</div>}
      </div>
    </div>
  );
}
