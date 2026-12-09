/** Aviso à sessão (`useSession`): o login por passkey guardou o token; falta carregar usuário e organizações. */
export const PASSKEY_LOGIN_EVENT = "fincla:passkey-login";
/** Aviso ao convite (`PasskeyOffer`): o login por SENHA terminou (`detail.userId`). */
export const PASSKEY_OFFER_EVENT = "fincla:passkey-offer";
/** Aviso à lista de aparelhos (`PasskeySettings`): o servidor pode ter mudado as biometrias (ex.: troca de senha as remove). */
export const PASSKEYS_CHANGED_EVENT = "fincla:passkeys-changed";
