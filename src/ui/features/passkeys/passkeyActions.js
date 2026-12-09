import axios from "axios";
import { startAuthentication, startRegistration } from "@simplewebauthn/browser";

import { handleApiError } from "../../../api/client";
import { getLoginOptions, getRegistrationOptions, verifyLogin, verifyRegistration } from "../../../api/passkeys";
import { PASSKEY_LOGIN_EVENT } from "./passkeyEvents.js";
import { isPasskeyCancel, passkeyDeviceName, readPasskeyEnvironment } from "./passkeyPlatform.js";

/**
 * Cerimônia de login. `useBrowserAutofill: true` espera o usuário escolher a passkey no preenchimento
 * automático do campo de e-mail (a promessa só resolve quando ele escolhe, ou rejeita se for cancelada).
 * Em sucesso o token já está guardado e a sessão é avisada, como no login por senha.
 */
export async function loginWithPasskey({ useBrowserAutofill = false, isCurrent = null } = {}) {
  const { challenge_id, options } = await getLoginOptions();
  // Outra cerimônia (o botão) tomou a vez enquanto as opções vinham: não abre a do autofill por cima.
  if (isCurrent && !isCurrent()) throw Object.assign(new Error("superseded"), { name: "AbortError" });
  const credential = await startAuthentication({ optionsJSON: options, useBrowserAutofill });
  const result = await verifyLogin({ challenge_id, credential });
  window.dispatchEvent(new CustomEvent(PASSKEY_LOGIN_EVENT));
  return result;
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
 */
export async function registerThisDevice({ requestPassword = null } = {}) {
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
  const { challenge_id, options } = ceremony;
  const credential = await startRegistration({ optionsJSON: options });
  return verifyRegistration({ challenge_id, credential, name: passkeyDeviceName(readPasskeyEnvironment()) });
}

/** O backend respondeu (com mensagem própria); distingue de falhas do navegador/biometria. */
export const isApiError = (error) => axios.isAxiosError(error) && Boolean(error.response);

export const REGISTER_ALREADY = "Este aparelho já está cadastrado.";
export const REGISTER_FAILED = "Não foi possível ativar agora. Tente de novo.";

/** Mensagem para uma falha ao cadastrar o aparelho; `null` quando o usuário só fechou o diálogo do sistema. */
export function describeRegisterError(error) {
  if (error?.name === "InvalidStateError") return REGISTER_ALREADY;
  if (isPasskeyCancel(error)) return null;
  if (isTooManyAttempts(error)) return TOO_MANY_ATTEMPTS;
  return isApiError(error) ? handleApiError(error) : REGISTER_FAILED;
}

/** Mensagem para uma falha do login por biometria (botão ou preenchimento); `null` = cancelou, sem alarde. */
export function describeLoginError(error, fallback) {
  if (isPasskeyCancel(error)) return null;
  if (isTooManyAttempts(error)) return TOO_MANY_ATTEMPTS;
  return isApiError(error) ? handleApiError(error) : fallback;
}
