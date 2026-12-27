import { useCallback, useEffect, useState } from "react";
import { ACCESS_DENIED_EVENT } from "../../api/accessEvents";
import { Card, Btn, PageTitle } from "../components/primitives.jsx";
import { T } from "../tokens.js";
import { G } from "../typography.js";

/**
 * A member (joined by invitation, no plan of their own) whose account owner has no active right.
 * There is nothing for the member to pay: no payment link or checkout path lives here.
 */
export function isOwnerInactiveMember(user) {
  const subscription = user?.subscription;
  return subscription?.gateway_provider === "member" && subscription?.access_reason === "owner_inactive";
}

export const OWNER_INACTIVE_COPY = {
  explanation: "O acesso a esta conta depende da assinatura de quem é dono dela, que não está ativa agora.",
  kept: "Seus dados continuam guardados. Quando o dono regularizar, seu acesso volta sozinho.",
};

export function MemberAccessPausedPage({ session }) {
  return <main className="fincla-scroll" style={{ ...G, height: "100%", overflowY: "auto", boxSizing: "border-box", padding: "32px 20px", background: T.bg, color: T.ink }}>
    <Card style={{ maxWidth: 560, margin: "0 auto", padding: 24 }}>
      <img src="/logo.png" alt="Fincla" width={40} height={40} />
      <PageTitle sans="Seu acesso está" serif="pausado" />
      <p>Conta: {session.user?.email}</p>
      <p style={{ lineHeight: 1.6, color: T.inkMid }}>{OWNER_INACTIVE_COPY.explanation}</p>
      <p style={{ lineHeight: 1.6, color: T.inkMid }}>{OWNER_INACTIVE_COPY.kept}</p>
      <p><a href="mailto:contato@fincla.com" style={{ color: T.blue }}>Falar com o suporte</a></p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <Btn disabled={session.isLoading} onClick={session.bootstrap}>Verificar acesso</Btn>
        <Btn onClick={session.signOut}>Sair da conta</Btn>
      </div>
    </Card>
  </main>;
}

/**
 * The organization the person is looking at answered `403 owner_inactive` (the code, never the text): its owner has no
 * right. Returns that organization's id while it is the active one, and `retry` to forget the warning.
 */
export function useOwnerInactiveOrg(activeOrgId) {
  const [blocked, setBlocked] = useState(null);
  useEffect(() => {
    const onDenied = (event) => {
      const detail = event.detail;
      if (detail?.code !== "owner_inactive") return;
      setBlocked(detail.organizationId ?? activeOrgId ?? null);
    };
    window.addEventListener(ACCESS_DENIED_EVENT, onDenied);
    return () => window.removeEventListener(ACCESS_DENIED_EVENT, onDenied);
  }, [activeOrgId]);
  const retry = useCallback(() => setBlocked(null), []);
  return { blockedOrgId: blocked && blocked === activeOrgId ? blocked : null, retry };
}

/** Shown in place of the content of an account whose owner lost access; the way out is the person's own account. */
export function OwnerInactiveOrgNotice({ ownOrganization, onSwitch, onRetry }) {
  return <Card role="alert" style={{ maxWidth: 560, margin: "32px auto", padding: 24 }}>
    <PageTitle sans="Acesso a esta conta" serif="pausado" />
    <p style={{ lineHeight: 1.6, color: T.inkMid }}>{OWNER_INACTIVE_COPY.explanation}</p>
    <p style={{ lineHeight: 1.6, color: T.inkMid }}>{OWNER_INACTIVE_COPY.kept}</p>
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      {ownOrganization ? <Btn variant="dark" onClick={() => onSwitch(ownOrganization.id)}>Ir para minha conta</Btn> : null}
      <Btn onClick={onRetry}>Tentar de novo</Btn>
    </div>
  </Card>;
}
