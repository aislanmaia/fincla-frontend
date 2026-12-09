import { Btn } from "../../components/primitives";
import { T } from "../../tokens";
import { G, S } from "../../typography";

/** Abertura sem conseguir falar com o servidor: a sessão continua válida, só falta rede. */
export function ConnectionErrorScreen({ onRetry }) {
  return (
    <div role="alert" style={{ ...G, height: "100%", display: "flex", alignItems: "safe center", justifyContent: "center", overflowY: "auto", background: T.bg, padding: 24 }}>
      <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 16, padding: "28px 24px", width: "100%", maxWidth: 360, textAlign: "center", boxShadow: T.sm }}>
        <img src="/logo.png" alt="Fincla" width={32} height={32} style={{ objectFit: "contain", display: "block", margin: "0 auto 14px" }} />
        <div style={{ ...S, fontSize: 26, color: T.ink, marginBottom: 10 }}>Não foi possível conectar ao Fincla</div>
        <div style={{ ...G, fontSize: 14, color: T.inkMid, lineHeight: 1.6, marginBottom: 20 }}>Verifique sua internet e tente de novo.</div>
        <Btn variant="dark" full onClick={() => onRetry()}>Tentar de novo</Btn>
      </div>
    </div>
  );
}
