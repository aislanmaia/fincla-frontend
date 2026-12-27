import { clearRequestMemory } from "../cards/model/hooks/requestKey.js";
import { clearDebtNotice } from "../debts/shared/debtNotice.jsx";
import axios from "axios";
import { ACCOUNT_SWITCHED_EVENT, adoptStoredAccount, refreshAfterEntitlementChange, storedTokenEntitlement } from "../../../api/session";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  formatSessionApiError,
  getCurrentUser,
  getMyOrganizations,
  isAuthenticated,
  login as loginApi,
  logout as logoutApi,
  requestPasswordReset as requestPasswordResetApi,
  resetPasswordWithToken as resetPasswordWithTokenApi,
} from "../../data/sessionAdapter";
import {
  buildSessionAfterOnboarding,
  isOnboardingRequired,
} from "./sessionState.js";
import { consultantMemberships, personalOrganizations } from "./personalOrganizations.js";
import { viewedClientStore } from "../clientView/viewedClientStore.js";
import { clearAllEvaluations } from "../consultant/clientEvaluationStore.js";
import { clearAllPortfolioSummaries } from "../consultant/portfolioSummaryStore.js";
import { clearAllPortfolioTrends } from "../consultant/portfolioTrendsStore.js";
import { clearCopiloto } from "../consultant/copilotoStore.js";
import { clearPostLoginRedirect } from "../../routing/postLoginRedirect.js";
import { teardownPushOnLogout } from "../../../pwa/push.js";
import { markSessionEnded, markSessionReady } from "../../../pwa/sessionSignal.js";
import { clearDashboardCache } from "../dashboard/dashboardCache.js";
import { isTransientBootstrapError } from "./transientError.js";
import { markAccessReviewPending } from "../security/accessReviewPending.js";
import { PASSKEY_LOGIN_EVENT } from "../passkeys/passkeyEvents.js";

/** Sessão recusada pelo servidor (crachá vencido, renovação negada): não é erro da pessoa, é aviso.
 * Só o 401: um 403 é uma recusa com motivo (conta bloqueada, por exemplo) e a frase do servidor diz qual. */
const SESSION_ENDED_MESSAGE = "Sua sessão terminou. Entre novamente para continuar.";

function isAuthFailure(error) {
  return axios.isAxiosError(error) && error.response?.status === 401;
}

const ACTIVE_ORG_KEY = "fincla_active_org_id";

const EMPTY_SESSION = {
  isAuthenticated: false,
  isBootstrapping: true,
  isLoading: false,
  error: "",
  /** Aviso neutro (não é erro da pessoa): a sessão terminou. A tela de login mostra em tom de informação. */
  notice: "",
  /** Abertura sem conseguir falar com o servidor (rede/servidor fora): a sessão NÃO caiu; o app oferece "Tentar de novo". */
  connectionError: false,
  user: null,
  organizations: [],
  /** Contas de CLIENTE do consultor (`role: consultant`): fora do app pessoal. */
  consultantMemberships: [],
  activeOrgId: null,
};

function readStoredActiveOrgId() {
  return window.localStorage.getItem(ACTIVE_ORG_KEY);
}

function persistActiveOrgId(orgId) {
  if (orgId) {
    window.localStorage.setItem(ACTIVE_ORG_KEY, orgId);
    return;
  }

  window.localStorage.removeItem(ACTIVE_ORG_KEY);
}

/** Com um cliente em exibição nesta aba, "Minha conta" não se reescreve. */
function persistPersonalOrgId(orgId) {
  if (viewedClientStore.read()) return;
  persistActiveOrgId(orgId);
}

/**
 * A assinatura trava o app (sem orgs carregadas)? A MESMA regra no `bootstrap` e
 * no `refreshAccess`: antes o refresh tratava `is_entitled` ausente como travado e
 * zerava as orgs ao voltar para a aba — e, sem orgs, o consultor que tem conta
 * pessoal seria tirado do app pessoal (ver `personalAreaDecision`).
 */
function accessLocked(user) {
  const subscription = user?.subscription;
  return subscription?.is_entitled === false || (subscription?.status === "pending_payment" && subscription?.is_entitled !== true);
}

function pickActiveOrgId(organizations) {
  if (!organizations.length) return null;

  const storedOrgId = readStoredActiveOrgId();
  const stillExists = organizations.some(
    (item) => item.organization.id === storedOrgId,
  );

  return stillExists ? storedOrgId : organizations[0].organization.id;
}

export function useSession() {
  const [session, setSession] = useState(EMPTY_SESSION);
  // O cliente em exibição NESTA aba (`sessionStorage`); `null` = conta pessoal.
  const [viewedClient, setViewedClientState] = useState(() => viewedClientStore.read());
  const setViewedClient = useCallback((choice) => {
    setViewedClientState(viewedClientStore.write(choice));
  }, []);

  // Uma tentativa por divergência: o banco diz "tem direito" e o crachá guardado diz que não.
  const entitlementRenewalTriedRef = useRef(false);
  // Época da sessão: sobe a cada `bootstrap`, saída e troca de conta. Quem começou numa época anterior (bootstrap,
  // refreshAccess, refreshMemberships) não grava nada quando volta: o que ele trouxe é de outra sessão.
  const sessionEpochRef = useRef(0);

  // Todo fim de sessão passa por aqui — logout, token expirado e falha de
  // bootstrap. É o único ponto por onde dá para garantir que nada de um usuário
  // sobrevive para o próximo.
  const resetSession = useCallback((next = {}) => {
    // As avaliações de IA do consultor vivem num store de módulo (fora do React,
    // para a run sobreviver ao fechamento do painel). Sair da conta não recarrega
    // a página, então esse store atravessaria o logout: o próximo consultor a
    // entrar nesta aba veria a análise que o anterior mandou gerar. O mesmo vale
    // para o relatório da base (A2), que tem o mesmo tipo de store.
    clearAllEvaluations();
    clearAllPortfolioSummaries();
    clearAllPortfolioTrends();
    // A conversa do Copiloto (A4) vive fora do React pela MESMA razão — sem isto,
    // o próximo consultor a logar nesta aba herdaria o thread do anterior.
    clearCopiloto();
    // Os dados da Visão Geral (cache, formato e alturas guardados) são da pessoa que saiu.
    clearDashboardCache();
    // As respostas em memória dos pedidos de Cartões também são de quem saiu (revisita nunca mostra o dado do anterior).
    clearRequestMemory();
    // O aviso com Desfazer de Dívidas (vive fora do React) é de quem saiu.
    clearDebtNotice();
    // A escolha do cliente também: voltar a entrar nunca reabre o painel dele.
    setViewedClient(null);
    markSessionEnded();
    entitlementRenewalTriedRef.current = false;
    setSession({
      ...EMPTY_SESSION,
      isBootstrapping: false,
      ...next,
    });
  }, [setViewedClient]);

  /** Devolve false quando a renovação encerrou a sessão (o token sumiu): quem chamou não segue. */
  const renewStaleEntitlement = useCallback(async (user) => {
    if (accessLocked(user) || storedTokenEntitlement() !== false) {
      if (storedTokenEntitlement() !== false) entitlementRenewalTriedRef.current = false;
      return true;
    }
    if (entitlementRenewalTriedRef.current) return true;
    entitlementRenewalTriedRef.current = true;
    try {
      await refreshAfterEntitlementChange();
    } catch {
      // Segue com o crachá atual: a tela não quebra por causa da renovação.
    }
    return isAuthenticated();
  }, []);

  const connectionErrorRef = useRef(false);
  connectionErrorRef.current = session.connectionError;

  /** Corre o bootstrap e diz se ele foi superado por outra execução (ou por troca de conta/saída): nesse caso não gravou nada. */
  const runBootstrap = useCallback(async () => {
    const run = ++sessionEpochRef.current;
    const superseded = () => sessionEpochRef.current !== run;
    const done = (result) => ({ session: result, superseded: false });
    const dropped = { session: null, superseded: true };

    if (!isAuthenticated()) {
      persistActiveOrgId(null);
      resetSession();
      return done(null);
    }

    setSession((current) => ({
      ...current,
      isBootstrapping: true,
      isLoading: true,
      error: "",
      notice: "",
      connectionError: false,
    }));

    try {
      const user = await getCurrentUser();
      if (superseded()) return dropped;
      // Renovação que encerrou a sessão (sem token depois dela): o aviso já foi dado, o bootstrap para aqui.
      const renewed = await renewStaleEntitlement(user);
      if (superseded()) return dropped;
      if (!renewed) {
        resetSession({ notice: SESSION_ENDED_MESSAGE });
        return done(null);
      }
      const locked = accessLocked(user);
      if (locked) setViewedClient(null);
      const orgResponse = locked
        ? { organizations: [] }
        : await getMyOrganizations();
      if (superseded()) return dropped;

      // Só as orgs do app pessoal: vínculo de consultor é org de CLIENTE, e a
      // sessão nunca pode escolhê-la como "Minha conta" (ver personalOrganizations).
      const organizations = personalOrganizations(orgResponse.organizations);
      const activeOrgId = pickActiveOrgId(organizations);

      persistPersonalOrgId(activeOrgId);

      const nextSession = {
        isAuthenticated: true,
        isBootstrapping: false,
        isLoading: false,
        error: "",
        notice: "",
        connectionError: false,
        user,
        organizations,
        consultantMemberships: consultantMemberships(orgResponse.organizations),
        activeOrgId,
      };

      setSession(nextSession);
      // Avisa o PWA (startPwa) que há usuário logado: ele revincula o aparelho e atualiza o selo.
      // Flag de módulo (o evento pode passar antes de o PWA carregar, no início a frio) + evento para quem já está ouvindo.
      markSessionReady(user?.id);
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("fincla:session-ready"));
      return done(nextSession);
    } catch (error) {
      if (superseded()) return dropped;
      // Rede ruim / servidor frio / 5xx: a sessão é válida, só não deu para confirmar.
      // Mantém token e assinatura de push; só uma falha de autenticação encerra a sessão.
      if (isTransientBootstrapError(error)) {
        setSession({ ...EMPTY_SESSION, isBootstrapping: false, connectionError: true });
        return done(null);
      }
      // Sessão que cai sem "Sair": o aparelho também deixa de receber os avisos desta conta (token ainda presente aqui).
      teardownPushOnLogout().catch(() => {});
      logoutApi();
      persistActiveOrgId(null);
      resetSession(isAuthFailure(error) ? { notice: SESSION_ENDED_MESSAGE } : { error: formatSessionApiError(error) });
      return done(null);
    }
  }, [renewStaleEntitlement, resetSession, setViewedClient]);

  const bootstrap = useCallback(async () => (await runBootstrap()).session, [runBootstrap]);

  const refreshAccess = useCallback(async () => {
    if (!isAuthenticated()) return null;
    const epoch = sessionEpochRef.current;
    const superseded = () => sessionEpochRef.current !== epoch;
    try {
      const user = await getCurrentUser();
      if (superseded()) return null;
      const renewed = await renewStaleEntitlement(user);
      if (superseded()) return null;
      if (!renewed) {
        resetSession({ notice: SESSION_ENDED_MESSAGE });
        return null;
      }
      const entitled = !accessLocked(user);
      const memberships = entitled ? (await getMyOrganizations()).organizations : [];
      if (superseded()) return null;
      const organizations = personalOrganizations(memberships);
      const activeOrgId = entitled ? pickActiveOrgId(organizations) : null;
      if (!entitled) setViewedClient(null);
      persistPersonalOrgId(activeOrgId);
      setSession((current) => ({ ...current, user, organizations, consultantMemberships: consultantMemberships(memberships), activeOrgId }));
      return user;
    } catch {
      // A failed refresh must not log out a valid user. An expired JWT is
      // already handled by fincla:auth-expired in the API client.
      return null;
    }
  }, [renewStaleEntitlement, resetSession, setViewedClient]);

  /** Relê só os vínculos de consultor (a visão do cliente confirma o acesso). Falha sobe para quem chamou. */
  const refreshMemberships = useCallback(async () => {
    const epoch = sessionEpochRef.current;
    const list = consultantMemberships((await getMyOrganizations()).organizations);
    // Superado (saída ou troca de conta): `null` = "não sei", nunca a lista da sessão anterior.
    if (sessionEpochRef.current !== epoch) return null;
    setSession((current) => (current.isAuthenticated ? { ...current, consultantMemberships: list } : current));
    return list;
  }, []);

  useEffect(() => {
    bootstrap();

    const handleAuthExpired = () => {
      // O interceptor já apagou o token: só o navegador e o selo (o backend limpa a assinatura no 410).
      teardownPushOnLogout().catch(() => {});
      resetSession({ notice: SESSION_ENDED_MESSAGE });
    };

    // Login por passkey (feito na tela de login): o token já está guardado, o resto é o mesmo do login por senha.
    const handlePasskeyLogin = () => { void bootstrap(); };

    // Voltou a internet com a tela "Não foi possível conectar" aberta: tenta sozinho.
    const handleOnline = () => { if (connectionErrorRef.current) void bootstrap(); };

    // Outra pessoa entrou em outra aba: esta aba recomeça como quem está no armazenamento (o token NÃO é apagado).
    const handleAccountSwitched = () => {
      // A aba passa a ser da pessoa que está no armazenamento; o `bootstrap` abaixo é uma execução nova
      // (a época sobe e quem estava em voo fica superado).
      adoptStoredAccount();
      persistActiveOrgId(null);
      resetSession();
      void bootstrap();
    };

    window.addEventListener("fincla:auth-expired", handleAuthExpired);
    window.addEventListener(ACCOUNT_SWITCHED_EVENT, handleAccountSwitched);
    window.addEventListener("online", handleOnline);
    window.addEventListener(PASSKEY_LOGIN_EVENT, handlePasskeyLogin);
    return () => {
      window.removeEventListener("fincla:auth-expired", handleAuthExpired);
      window.removeEventListener(ACCOUNT_SWITCHED_EVENT, handleAccountSwitched);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener(PASSKEY_LOGIN_EVENT, handlePasskeyLogin);
    };
  }, [bootstrap, resetSession]);

  useEffect(() => {
    if (!session.isAuthenticated) return undefined;
    const onVisible = () => { if (document.visibilityState === "visible") void refreshAccess(); };
    document.addEventListener("visibilitychange", onVisible);
    const subscription = session.user?.subscription;
    const deadlines = [subscription?.courtesy_until, subscription?.current_period_end]
      .map((value) => value ? new Date(value).getTime() : NaN)
      .filter((value) => Number.isFinite(value) && value > Date.now());
    const next = deadlines.length ? Math.min(...deadlines) : null;
    const timer = next == null ? null : window.setTimeout(() => { void refreshAccess(); }, Math.min(next - Date.now() + 1000, 2147483647));
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (timer != null) window.clearTimeout(timer);
    };
  }, [session.isAuthenticated, session.user?.subscription?.courtesy_until, session.user?.subscription?.current_period_end, refreshAccess]);

  const signIn = useCallback(
    async (email, password) => {
      setSession((current) => ({
        ...current,
        isLoading: true,
        error: "",
        notice: "",
      }));

      try {
        await loginApi(email, password);
        const { session: nextSession, superseded } = await runBootstrap();
        // Outra execução (troca de conta, saída) assumiu a sessão: esta não devolve nada nem toca no estado.
        if (superseded) return null;

        if (!nextSession) {
          throw new Error("Não foi possível carregar sua sessão.");
        }

        return nextSession;
      } catch (error) {
        const message = formatSessionApiError(error);

        setSession((current) => ({
          ...current,
          isLoading: false,
          isBootstrapping: false,
          isAuthenticated: false,
          error: message,
          notice: "",
        }));

        throw new Error(message);
      }
    },
    [runBootstrap],
  );

  const signOut = useCallback(() => {
    sessionEpochRef.current += 1;
    // Antes de apagar o token: o aparelho não pode continuar recebendo avisos desta conta. Sem esperar nem falhar.
    teardownPushOnLogout().catch(() => {});
    logoutApi();
    persistActiveOrgId(null);
    clearPostLoginRedirect();
    resetSession();
  }, [resetSession]);

  const requestPasswordReset = useCallback(async (email) => {
    try {
      await requestPasswordResetApi(email);
    } catch (error) {
      throw new Error(formatSessionApiError(error));
    }
  }, []);

  const resetPasswordWithToken = useCallback(async (token, newPassword) => {
    try {
      await resetPasswordWithTokenApi(token, newPassword);
      markAccessReviewPending();
    } catch (error) {
      throw new Error(formatSessionApiError(error));
    }
  }, []);

  const setActiveOrganization = useCallback((orgId) => {
    persistActiveOrgId(orgId);
    setSession((current) => ({
      ...current,
      activeOrgId: orgId,
    }));
  }, []);

  /** Aplica à sessão a resposta de `PATCH /users/me` (ex.: o fuso próprio): o usuário muda sem recarregar. */
  const updateUser = useCallback((patch) => {
    setSession((current) => (current.user && patch ? { ...current, user: { ...current.user, ...patch } } : current));
  }, []);

  const completeOnboarding = useCallback((onboardingResult) => {
    const nextSession = buildSessionAfterOnboarding({
      currentSession: session,
      onboardingResult,
    });
    persistActiveOrgId(nextSession.activeOrgId);
    setSession(nextSession);
    return nextSession;
  }, [session]);

  const onboardingRequired = useMemo(() => isOnboardingRequired(session), [session]);

  return {
    ...session,
    onboardingRequired,
    viewedClient,
    setViewedClient,
    refreshMemberships,
    bootstrap,
    refreshAccess,
    completeOnboarding,
    signIn,
    signOut,
    requestPasswordReset,
    resetPasswordWithToken,
    setActiveOrganization,
    updateUser,
  };
}
