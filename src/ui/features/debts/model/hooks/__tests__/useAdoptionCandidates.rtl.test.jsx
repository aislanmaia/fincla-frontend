// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { clearRequestMemory } from "../../../../cards/model/hooks/requestKey.js";
import { useAdoptionCandidates } from "../useAdoptionCandidates.js";
import { fail, hold, installHttp, ok } from "./debtHttpDouble.js";

let http;
beforeEach(() => clearRequestMemory());
afterEach(() => { http?.uninstall(); http = null; clearRequestMemory(); });

const items = (...ids) => ({ items: ids.map((id) => ({ series_id: id, description: id })) });
const undoOf = (ids) => ({ method: "POST", path: "/v1/debts/adoption-candidates/undismiss", body: { series_ids: ids } });

describe("useAdoptionCandidates (E8 + E28)", () => {
  it("filtros pela metade (valor sem dia/moeda) não pedem nada", async () => {
    http = installHttp([{ match: /adoption-candidates$/, reply: () => ok(items("s1")) }]);
    const { result } = renderHook(() => useAdoptionCandidates({ organizationId: "org-a", installmentAmount: "1873.47" }));
    await act(async () => {});
    expect(result.current.status).toBe("idle");
    expect(http.calls).toHaveLength(0);
  });

  it("os três filtros juntos vão como parâmetros (com next_due_date e include_dismissed)", async () => {
    http = installHttp([{ match: /adoption-candidates$/, reply: () => ok(items("s1")) }]);
    const { result } = renderHook(() => useAdoptionCandidates({
      organizationId: "org-a", installmentAmount: "1873.47", dueDay: 10, currency: "BRL", nextDueDate: "2027-01-10", includeDismissed: true,
    }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(http.calls[0].params).toEqual({
      organization_id: "org-a", installment_amount: "1873.47", due_day: 10, currency: "BRL", next_due_date: "2027-01-10", include_dismissed: true,
    });
  });

  it("sem filtros (aviso da lista) pede só a organização", async () => {
    http = installHttp([{ match: /adoption-candidates$/, reply: () => ok(items("s1", "s2")) }]);
    const { result } = renderHook(() => useAdoptionCandidates({ organizationId: "org-a" }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(http.calls[0].params).toEqual({ organization_id: "org-a" });
    expect(result.current.data.items).toHaveLength(2);
  });

  it("R-G15: resposta atrasada da organização anterior é descartada", async () => {
    const slowA = hold();
    http = installHttp([{ match: /adoption-candidates$/, reply: (c) => (c.params.organization_id === "org-a" ? slowA.reply() : ok(items("b1"))) }]);
    const { result, rerender } = renderHook(({ org }) => useAdoptionCandidates({ organizationId: org }), { initialProps: { org: "org-a" } });
    await act(async () => {});
    rerender({ org: "org-b" });
    await waitFor(() => expect(result.current.data?.items[0].series_id).toBe("b1"));
    await act(async () => slowA.release(ok(items("a1"))));
    await act(async () => {});
    expect(result.current.data.items[0].series_id).toBe("b1");
  });

  it("'Agora não' (dismiss): POST E28, recarrega a lista e devolve o Desfazer que refaz o undismiss", async () => {
    let dismissed = [];
    http = installHttp([
      { method: "POST", match: /adoption-candidates\/dismiss$/, reply: (c) => { dismissed = c.data.series_ids; return ok({ dismissed_series_ids: c.data.series_ids, undo: undoOf(c.data.series_ids) }); } },
      { method: "POST", match: /adoption-candidates\/undismiss$/, reply: (c) => { dismissed = []; return ok({ dismissed_series_ids: c.data.series_ids, undo: { method: "POST", path: "/v1/debts/adoption-candidates/dismiss", body: c.data } }); } },
      { method: "GET", match: /adoption-candidates$/, reply: () => ok(items(...["s1", "s2"].filter((id) => !dismissed.includes(id)))) },
    ]);
    const { result } = renderHook(() => useAdoptionCandidates({ organizationId: "org-a" }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    let out;
    await act(async () => { out = await result.current.dismiss(["s1"]); });
    expect(out.ok).toBe(true);
    const post = http.calls.find((c) => c.method === "POST");
    expect(post).toMatchObject({ path: "/debts/adoption-candidates/dismiss", params: { organization_id: "org-a" }, data: { series_ids: ["s1"] } });
    await waitFor(() => expect(result.current.data.items.map((i) => i.series_id)).toEqual(["s2"]));

    await act(async () => { await out.undo.run(); });
    const replay = http.calls.filter((c) => c.method === "POST")[1];
    expect(replay).toMatchObject({ path: "/debts/adoption-candidates/undismiss", params: { organization_id: "org-a" }, data: { series_ids: ["s1"] } });
    await waitFor(() => expect(result.current.data.items.map((i) => i.series_id)).toEqual(["s1", "s2"]));
  });

  it("undismiss direto: POST E28 undismiss", async () => {
    http = installHttp([
      { method: "POST", match: /undismiss$/, reply: (c) => ok({ dismissed_series_ids: c.data.series_ids, undo: undoOf([]) }) },
      { method: "GET", match: /adoption-candidates$/, reply: () => ok(items("s1")) },
    ]);
    const { result } = renderHook(() => useAdoptionCandidates({ organizationId: "org-a", includeDismissed: true }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await act(async () => { await result.current.undismiss(["s9"]); });
    expect(http.calls.find((c) => c.method === "POST")).toMatchObject({ path: "/debts/adoption-candidates/undismiss", data: { series_ids: ["s9"] } });
  });

  it("falha ao dispensar: a lista não muda e vem a mensagem genérica de salvar", async () => {
    http = installHttp([
      { method: "POST", match: /dismiss$/, reply: () => fail(500) },
      { method: "GET", match: /adoption-candidates$/, reply: () => ok(items("s1")) },
    ]);
    const { result } = renderHook(() => useAdoptionCandidates({ organizationId: "org-a" }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    let out;
    await act(async () => { out = await result.current.dismiss(["s1"]); });
    expect(out.ok).toBe(false);
    expect(result.current.actionError).toBe("Não foi possível salvar. Tente de novo.");
    expect(result.current.data.items.map((i) => i.series_id)).toEqual(["s1"]);
    expect(http.count(/adoption-candidates$/)).toBe(1);
  });
});
