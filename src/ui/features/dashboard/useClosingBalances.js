import { getOrgBalances } from "../../../api/balances";
import { useBalanceAtDate } from "./useOpeningBalance.js";

const readAccounts = (organizationId, atDate) =>
  getOrgBalances(organizationId, atDate).then((res) => (Array.isArray(res?.accounts) ? res.accounts : null));

/**
 * O saldo de CADA conta no último dia de um período encerrado (`GET /balances?at_date=`, #381):
 * a lista e o Saldo total do card falam desse dia, nunca de hoje. `value` = as contas
 * (`{ account_id, name, currency, balance, include_in_total }`) quando `status` é `ready`.
 * Só lê com `enabled` (período encerrado); estados em `useBalanceAtDate`.
 */
export function useClosingBalances({ organizationId, enabled, atDate, refreshKey = 0 }) {
  const { value, ...rest } = useBalanceAtDate({ organizationId, enabled, atDate, refreshKey, read: readAccounts });
  return { ...rest, accounts: value };
}
