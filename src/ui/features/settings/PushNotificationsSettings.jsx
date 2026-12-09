import { useCallback, useEffect, useState } from "react";
import { Bell } from "lucide-react";

import { getPushConfig } from "../../../api/push";
import { InstallSheet, useInstallSupport } from "../../../pwa/InstallSheet.jsx";
import { getDeviceState, getPushSupport, subscribe, subscriptionMatchesKey, unsubscribe } from "../../../pwa/push.js";
import { Switch } from "../../components/Switch.jsx";
import { useClientView } from "../clientView/clientViewContext.js";
import { RADIUS, SPACE, T } from "../../tokens";
import { SectionCard, SectionHeader } from "./SectionCard.jsx";
import { G, TYPE } from "../../typography";

const COPY = {
  title: "Avisos de fatura",
  sub: "Lembrete 3 dias antes, no dia do vencimento e se a fatura atrasar.",
  device: "Vale para este aparelho.",
  denied: "As notificações estão bloqueadas para o Fincla neste aparelho. Libere nas configurações do navegador.",
  iosWebview: "Abra o Fincla no Safari para instalar e receber avisos.",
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
  const [config, setConfig] = useState(null);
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
        const loaded = await getPushConfig();
        if (!alive) return;
        if (!loaded.enabled || !loaded.vapid_public_key) return;
        let current = getPushSupport();
        const device = current === "available" || current === "denied" ? await getDeviceState() : null;
        if (!alive) return;
        // Sem service worker pronto (nem em 3 s) o navegador não recebe push.
        if (device && !device.serviceWorker) current = "unsupported";
        const sub = device?.subscription ?? null;
        setSupport(current);
        setSubscribed(Boolean(sub) && current === "available" && subscriptionMatchesKey(sub, loaded.vapid_public_key));
        setConfig(loaded);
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
      const result = await subscribe(config);
      if (result.status === "subscribed") {
        setSubscribed(true);
        setMessage(COPY.on);
      } else if (result.status === "denied") {
        setSupport("denied");
      } else if (result.status !== "dismissed") {
        setMessage(COPY.failOn);
      }
    } else {
      const result = await unsubscribe();
      if (result.ok) {
        setSubscribed(false);
      } else {
        // Mostra o estado real: se o navegador já largou a assinatura, está desligado (o backend limpa no 410).
        const { subscription } = await getDeviceState();
        const still = Boolean(subscription) && subscriptionMatchesKey(subscription, config.vapid_public_key);
        setSubscribed(still);
        if (still) setMessage(COPY.failOff);
      }
    }
    setBusy(false);
  }, [busy, config]);

  if (isClientView || !ready || !config) return null;

  let control = null;
  let extra = null;
  if (support === "available" || support === "denied") {
    control = <Switch checked={subscribed && support === "available"} onChange={toggle} ariaLabel={COPY.title} disabled={support === "denied" || busy} />;
    if (support === "denied") extra = <p style={note}>{COPY.denied}</p>;
  } else if (support === "ios-needs-install") {
    // "none" no iOS = webview de app (Instagram, WhatsApp...): não há "Adicionar à Tela de Início" lá.
    extra = installSupport === "none" ? <p style={note}>{COPY.iosWebview}</p> : (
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
    <SectionCard>
      <SectionHeader icon={<Bell size={16} color={T.blue} />} title="Notificações" />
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
    </SectionCard>
  );
}
