import { useCallback, useEffect, useState } from "react";
import { Bell } from "lucide-react";

import { getPushConfig } from "../../../api/push";
import { InstallSheet, useInstallSupport } from "../../../pwa/InstallSheet.jsx";
import { getCurrentSubscription, getPushSupport, subscribe, unsubscribe } from "../../../pwa/push.js";
import { Switch } from "../../components/Switch.jsx";
import { useClientView } from "../clientView/clientViewContext.js";
import { RADIUS, SPACE, T } from "../../tokens";
import { G, TYPE } from "../../typography";

const COPY = {
  title: "Avisos de fatura",
  sub: "Lembrete 3 dias antes, no dia do vencimento e se a fatura atrasar.",
  device: "Vale para este aparelho.",
  denied: "As notificações estão bloqueadas para o Fincla neste aparelho. Libere nas configurações do navegador.",
  iosInstall: "No iPhone, os avisos funcionam com o Fincla instalado na tela inicial.",
  unsupported: "Este navegador não recebe notificações.",
  on: "Avisos ligados neste aparelho",
  failOn: "Não foi possível ligar os avisos agora. Tente de novo.",
  failOff: "Não foi possível desligar os avisos agora. Tente de novo.",
};

const note = { ...G, ...TYPE.support, color: T.inkMid, margin: 0 };

/**
 * Bloco "Notificações" do Perfil (aba Conta). O liga/desliga é POR APARELHO: é a assinatura push do navegador.
 * Some quando o backend está desligado e na visão de cliente do consultor.
 */
export function PushNotificationsSettings() {
  const { isClientView } = useClientView();
  const installSupport = useInstallSupport();
  const [ready, setReady] = useState(false);
  const [backendOn, setBackendOn] = useState(false);
  const [support, setSupport] = useState("unsupported");
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    if (isClientView) return undefined;
    let alive = true;
    (async () => {
      try {
        const config = await getPushConfig();
        if (!alive) return;
        if (!config.enabled) return;
        const current = getPushSupport();
        const sub = current === "available" || current === "denied" ? await getCurrentSubscription() : null;
        if (!alive) return;
        setSupport(current);
        setSubscribed(Boolean(sub) && current === "available");
        setBackendOn(true);
        setReady(true);
      } catch {
        /* sem configuração, sem bloco */
      }
    })();
    return () => { alive = false; };
  }, [isClientView]);

  const toggle = useCallback(async (next) => {
    if (busy) return;
    setBusy(true);
    setMessage("");
    if (next) {
      const result = await subscribe();
      if (result.status === "subscribed") {
        setSubscribed(true);
        setMessage(COPY.on);
      } else if (result.status === "denied") {
        setSupport("denied");
      } else if (result.status !== "dismissed") {
        setMessage(COPY.failOn);
      }
    } else {
      const ok = await unsubscribe();
      if (ok) setSubscribed(false);
      else setMessage(COPY.failOff);
    }
    setBusy(false);
  }, [busy]);

  if (isClientView || !ready || !backendOn) return null;

  let control = null;
  let extra = null;
  if (support === "available" || support === "denied") {
    control = <Switch checked={subscribed && support === "available"} onChange={toggle} ariaLabel={COPY.title} disabled={support === "denied" || busy} />;
    if (support === "denied") extra = <p style={note}>{COPY.denied}</p>;
  } else if (support === "ios-needs-install") {
    extra = (
      <>
        <p style={note}>{COPY.iosInstall}</p>
        <button type="button" onClick={() => setSheetOpen(true)}
          style={{ ...G, ...TYPE.buttonSm, alignSelf: "flex-start", minHeight: 44, padding: `0 ${SPACE[16]}px`, background: "none", color: T.ink, border: `1px solid ${T.border}`, borderRadius: RADIUS.chip, cursor: "pointer" }}>
          Como instalar
        </button>
      </>
    );
  } else {
    extra = <p style={note}>{COPY.unsupported}</p>;
  }

  return (
    <div data-testid="push-settings" style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 16, overflow: "hidden", width: "100%" }}>
      <div style={{ padding: "20px 24px 14px", borderBottom: `1px solid ${T.border}`, display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ width: 36, height: 36, borderRadius: 10, background: T.blueLight, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Bell size={16} color={T.blue} />
        </div>
        <h2 style={{ ...G, fontSize: 16, fontWeight: 800, color: T.ink, margin: 0 }}>Notificações</h2>
      </div>
      <div style={{ padding: "16px 24px", display: "flex", flexDirection: "column", gap: SPACE[12] }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[16] }}>
          <div>
            <div style={{ ...G, ...TYPE.rowName, color: T.ink }}>{COPY.title}</div>
            <div style={{ ...G, ...TYPE.support, color: T.inkMid }}>{COPY.sub}</div>
          </div>
          {control}
        </div>
        {extra}
        {control && <p style={{ ...note, color: T.inkLight }}>{COPY.device}</p>}
        {message && <p role="status" style={note}>{message}</p>}
      </div>
      {sheetOpen && <InstallSheet support={installSupport === "ios-browser" ? "ios-browser" : "ios"} onClose={() => setSheetOpen(false)} />}
    </div>
  );
}
