import axios from "axios";
import { startAuthentication, startRegistration } from "@simplewebauthn/browser";

import { handleApiError } from "../../../api/client";
import { getLoginOptions, getRegistrationOptions, verifyLogin, verifyRegistration } from "../../../api/passkeys";
import { PASSKEY_LOGIN_EVENT } from "./passkeyEvents.js";
import { isPasskeyCancel, passkeyDeviceName, readPasskeyEnvironment } from "./passkeyPlatform.js";

/** Desafio vale 5 min no backend; as opções guardadas só são reaproveitadas dentro desta idade. */
const CACHE_MAX_AGE_MS = 4 * 60 * 1000;
/** Rejeição do sistema mais rápida que isto, sem o usuário ver nada, é gesto expirado — não cancelamento. */
const QUICK_REJECT_MS = 1500;
/** Espera de rede maior que isto antes da cerimônia: no iOS o gesto do toque já expirou. */
const LONG_NETWORK_MS = 2000;

export const GESTURE_LOST = "Não deu para abrir a biometria. Toque de novo.";

let loginOptionsCache = null;
/** Guarda as opções de login buscadas em segundo plano (autofill) para o botão usar sem esperar a rede. */
function cacheLoginOptions(ceremony) {
  loginOptionsCache = { ceremony, at: Date.now() };
}
function clearLoginOptionsCache(ceremony) {
  if (loginOptionsCache?.ceremony === ceremony) loginOptionsCache = null;
}
/** Esquece as opções guardadas (ao sair da tela de login). */
export function dropLoginOptions() {
  loginOptionsCache = null;
}
/** Entrega (uma vez) as opções guardadas ainda válidas, ou `null`. */
function takeCachedLoginOptions() {
  const cached = loginOptionsCache;
  loginOptionsCache = null;
  return cached && Date.now() - cached.at < CACHE_MAX_AGE_MS ? cached.ceremony : null;
}

/** Busca as opções de login em segundo plano (navegador sem autofill) e as guarda para o botão. */
export async function prefetchLoginOptions() {
  cacheLoginOptions(await getLoginOptions());
}

/** Roda a cerimônia do sistema; marca `gestureLost` num NotAllowedError que pode ser gesto expirado, não cancelamento. */
async function runCeremony(start, networkMs) {
  const startedAt = Date.now();
  try {
    return await start();
  } catch (error) {
    if (error?.name === "NotAllowedError" && (Date.now() - startedAt < QUICK_REJECT_MS || networkMs > LONG_NETWORK_MS)) {
      try { error.gestureLost = true; } catch { /* objeto imutável: segue como cancelamento */ }
    }
    throw error;
  }
}

/**
 * Cerimônia de login. `useBrowserAutofill: true` espera o usuário escolher a passkey no preenchimento
 * automático do campo de e-mail (a promessa só resolve quando ele escolhe, ou rejeita se for cancelada);
 * as opções buscadas ficam guardadas para o botão. Sem autofill (clique no botão) usa essas opções, se ainda
 * válidas, ou busca sem repetições longas, para o gesto do toque não expirar.
 * Erros do `verify` (depois que o usuário escolheu) levam `stage: "verify"`.
 * Em sucesso o token já está guardado e a sessão é avisada, como no login por senha.
 */
export async function loginWithPasskey({ useBrowserAutofill = false, isCurrent = null } = {}) {
  const cached = useBrowserAutofill ? null : takeCachedLoginOptions();
  const fetchStarted = Date.now();
  const ceremony = cached ?? (await getLoginOptions(useBrowserAutofill ? {} : { quick: true }));
  const networkMs = cached ? 0 : Date.now() - fetchStarted;
  // Outra cerimônia (o botão) tomou a vez enquanto as opções vinham: não abre a do autofill por cima.
  if (isCurrent && !isCurrent()) throw Object.assign(new Error("superseded"), { name: "AbortError" });
  if (useBrowserAutofill) cacheLoginOptions(ceremony);
  let credential;
  try {
    credential = await runCeremony(() => startAuthentication({ optionsJSON: ceremony.options, useBrowserAutofill }), useBrowserAutofill ? 0 : networkMs);
  } finally {
    if (useBrowserAutofill) clearLoginOptionsCache(ceremony);
  }
  try {
    const result = await verifyLogin({ challenge_id: ceremony.challenge_id, credential });
    window.dispatchEvent(new CustomEvent(PASSKEY_LOGIN_EVENT));
    return result;
  } catch (error) {
    if (error && typeof error === "object") error.stage = "verify";
    throw error;
  }
}

const errorDetail = (error) => (axios.isAxiosError(error) ? error.response?.data?.detail : undefined);

/** 403 do cadastro: a sessão é antiga e o backend quer a senha atual. */
export const isReauthRequired = (error) =>
  axios.isAxiosError(error) && error.response?.status === 403 && errorDetail(error)?.code === "passkey_reauth_required";

/** 429 do backend (limite de tentativas de biometria). */
export const isTooManyAttempts = (error) =>
  axios.isAxiosError(error) && (error.response?.status === 429 || errorDetail(error)?.code === "too_many_attempts");

/** Segundos de espera pedidos pelo backend (corpo ou cabeçalho Retry-After); `null` se não vieram. */
export function retryAfterSeconds(error) {
  if (!axios.isAxiosError(error)) return null;
  const raw = errorDetail(error)?.retry_after ?? error.response?.headers?.["retry-after"];
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

export const TOO_MANY_ATTEMPTS = "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.";
export const WRONG_PASSWORD = "Senha incorreta";

/**
 * Cadastra este aparelho para a conta logada. Se o backend pedir a senha (sessão antiga), chama
 * `requestPassword({ incorrect })` — que devolve a senha, ou `null` se o usuário desistir — e repete
 * com ela até acertar, desistir ou o backend limitar as tentativas (429).
 * `isCurrent` (opcional) dá a vez: se deixar de valer, aborta antes da cerimônia e antes do `verify`.
 * Se o sistema recusar a cerimônia por gesto expirado (rede/senha demoraram), o erro leva `gestureLost` e
 * `pendingCeremony`: a tela mostra "Tocar para continuar" e chama `resumeRegistration` num toque novo.
 */
export async function registerThisDevice({ requestPassword = null, isCurrent = null } = {}) {
  const fetchStarted = Date.now();
  let ceremony;
  try {
    ceremony = await getRegistrationOptions();
  } catch (error) {
    if (!isReauthRequired(error) || !requestPassword) throw error;
    let incorrect = false;
    for (;;) {
      const password = await requestPassword({ incorrect });
      if (password == null) throw Object.assign(new Error("password prompt cancelled"), { name: "AbortError" });
      try {
        ceremony = await getRegistrationOptions(password);
        break;
      } catch (retryError) {
        if (!isReauthRequired(retryError)) throw retryError;
        incorrect = true;
      }
    }
  }
  return completeRegistration(ceremony, { networkMs: Date.now() - fetchStarted, isCurrent });
}

/** Segunda metade do cadastro: cerimônia do sistema + `verify`, com as opções já obtidas. */
async function completeRegistration(ceremony, { networkMs = 0, isCurrent = null } = {}) {
  const stillCurrent = () => !isCurrent || isCurrent();
  const abort = () => Object.assign(new Error("superseded"), { name: "AbortError" });
  if (!stillCurrent()) throw abort();
  let credential;
  try {
    credential = await runCeremony(() => startRegistration({ optionsJSON: ceremony.options }), networkMs);
  } catch (error) {
    if (error?.gestureLost) error.pendingCeremony = ceremony;
    throw error;
  }
  if (!stillCurrent()) throw abort();
  return verifyRegistration({ challenge_id: ceremony.challenge_id, credential, name: passkeyDeviceName(readPasskeyEnvironment()) });
}

/** Retoma o cadastro com as opções guardadas (desafio de 5 min), a partir de um toque novo do usuário. */
export const resumeRegistration = (ceremony, { isCurrent = null } = {}) => completeRegistration(ceremony, { networkMs: 0, isCurrent });

/** O backend respondeu (com mensagem própria); distingue de falhas do navegador/biometria. */
export const isApiError = (error) => axios.isAxiosError(error) && Boolean(error.response);

export const REGISTER_ALREADY = "Este aparelho já está cadastrado.";
export const REGISTER_FAILED = "Não foi possível ativar agora. Tente de novo.";

/** Mensagem para uma falha ao cadastrar o aparelho; `null` quando o usuário só fechou o diálogo do sistema. */
export function describeRegisterError(error) {
  if (error?.name === "InvalidStateError") return REGISTER_ALREADY;
  if (error?.gestureLost) return GESTURE_LOST;
  if (isPasskeyCancel(error)) return null;
  if (isTooManyAttempts(error)) return TOO_MANY_ATTEMPTS;
  return isApiError(error) ? handleApiError(error) : REGISTER_FAILED;
}

/** Mensagem para uma falha do login por biometria (botão ou preenchimento); `null` = cancelou, sem alarde. */
export function describeLoginError(error, fallback) {
  if (error?.gestureLost) return GESTURE_LOST;
  if (isPasskeyCancel(error)) return null;
  if (isTooManyAttempts(error)) return TOO_MANY_ATTEMPTS;
  return isApiError(error) ? handleApiError(error) : fallback;
}
