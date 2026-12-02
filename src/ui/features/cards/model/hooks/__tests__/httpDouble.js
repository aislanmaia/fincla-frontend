import { AxiosError } from "axios";
import apiClient from "../../../../../../api/client";

/**
 * Dublê HTTP dos hooks de Cartões: troca o adaptador do `apiClient` real (interceptores rodam por cima), como o `fakeCardsApi`.
 * `routes` = [{ method?, match: RegExp (no caminho sem /v1), reply: (call) => { status, data } | Promise<…> }]. Sem rota → 404.
 * `hold()` devolve um pedido que só responde quando o teste manda: é como se prova que resposta atrasada não chega à tela.
 */
export function installHttp(routes) {
  const calls = [];
  const original = apiClient.defaults.adapter;
  apiClient.defaults.adapter = async (config) => {
    const path = String(config.url).replace(/^https?:\/\/[^/]+/, "").replace(/^\/v1/, "");
    const call = { method: (config.method || "get").toUpperCase(), path, params: config.params ?? {}, data: config.data ? JSON.parse(config.data) : undefined };
    calls.push(call);
    const route = routes.find((r) => (!r.method || r.method === call.method) && r.match.test(path));
    const out = route ? await route.reply(call) : { status: 404, data: {} };
    const response = { status: out.status, statusText: "", data: out.data, headers: {}, config };
    if (out.status >= 200 && out.status < 300) return response;
    throw new AxiosError(`Request failed with status code ${out.status}`, undefined, config, undefined, response);
  };
  return {
    calls,
    count: (re) => calls.filter((c) => re.test(c.path)).length,
    uninstall: () => { apiClient.defaults.adapter = original; },
  };
}

export const ok = (data) => ({ status: 200, data });
export const fail = (status = 500) => ({ status, data: { detail: "boom" } });

export function hold() {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  return { reply: () => gate, release: (out) => release(out) };
}

export const money = (amount, currency = "BRL") => ({ amount: Number(amount).toFixed(2), currency });
export const card = (o = {}) => ({ id: 1, public_id: "pub-1", description: "Principal", last4: "4821", currency: "BRL", credit_limit: money(8000), used_limit: money(6386.69), account_id: "acc-1", ...o });
export const invoiceWire = (o = {}) => ({
  month: "2026-11", due_date: "2026-12-07", closing_date: "2026-11-30", status: "open", is_overdue: false, paid_date: null,
  total_amount: money(1638.25), items: [], items_count: 9, category_breakdown: [], ...o,
});
