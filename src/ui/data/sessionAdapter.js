import {
  forgotPassword,
  getMyProfile,
  isAuthenticated,
  login as loginRequest,
  logout as logoutRequest,
  resetPassword as resetPasswordWithTokenRequest,
} from "../../api/auth";
import { handleApiError } from "../../api/client";
import { isTransientLoginFailure, withTransientRetries } from "../../api/loginResilience";
import { getMyOrganizations } from "../../api/organizations";

export async function getCurrentUser() {
  // Sem internet nenhuma: falha logo (a tela de reconexão volta sozinha no evento "online").
  if (typeof navigator !== "undefined" && navigator.onLine === false) return getMyProfile();
  // Absorve soluços curtos (rede móvel, cold start) antes de o app mostrar a tela de reconexão.
  return withTransientRetries(() => getMyProfile(), isTransientLoginFailure);
}

export {
  isAuthenticated,
  getMyOrganizations,
};

export const login = loginRequest;
export const logout = logoutRequest;

export const requestPasswordReset = forgotPassword;
export const resetPasswordWithToken = resetPasswordWithTokenRequest;

export function formatSessionApiError(error) {
  return handleApiError(error);
}
