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

/** Cadastra este aparelho para a conta logada. */
export async function registerThisDevice() {
  const { challenge_id, options } = await getRegistrationOptions();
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
  return isApiError(error) ? handleApiError(error) : REGISTER_FAILED;
}
