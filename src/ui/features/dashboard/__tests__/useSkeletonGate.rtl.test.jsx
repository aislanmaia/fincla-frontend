// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSkeletonGate } from "../useSkeletonGate.js";
import { readShape, writeShape, DEFAULT_SHAPE } from "../dashboardShape.js";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const at = (ms) => act(() => { vi.advanceTimersByTime(ms); });

describe("useSkeletonGate", () => {
  it("até 150 ms é 'blank'; depois 'skeleton'; chegando aos 200 ms o esqueleto fica até 450 ms", () => {
    const { result, rerender } = renderHook(({ l }) => useSkeletonGate(l), { initialProps: { l: true } });
    expect(result.current).toBe("blank");
    at(100);
    expect(result.current).toBe("blank");
    at(60); // 160 ms
    expect(result.current).toBe("skeleton");
    at(40); // 200 ms: o dado chega
    rerender({ l: false });
    expect(result.current).toBe("skeleton");
    at(200); // 400 ms: ainda dentro dos 300 ms de mínimo visível (visível desde 150)
    expect(result.current).toBe("skeleton");
    at(60); // 460 ms
    expect(result.current).toBe("enter");
  });

  it("carga rápida (< 150 ms) vai direto ao conteúdo, sem esqueleto e sem animação", () => {
    const { result, rerender } = renderHook(({ l }) => useSkeletonGate(l), { initialProps: { l: true } });
    at(80);
    rerender({ l: false });
    expect(result.current).toBe("content");
    at(1000);
    expect(result.current).toBe("content");
  });

  it("já pronto desde o primeiro render é 'content'", () => {
    const { result } = renderHook(() => useSkeletonGate(false));
    expect(result.current).toBe("content");
  });
});

describe("formato guardado", () => {
  it("devolve o padrão sem nada guardado e sem storage", () => {
    localStorage.clear();
    expect(readShape("o1")).toEqual(DEFAULT_SHAPE);
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("sem storage"); });
    expect(readShape("o1")).toEqual(DEFAULT_SHAPE);
    spy.mockRestore();
  });

  it("o padrão da 1ª visita é próximo do que a maioria das contas tem (3 linhas de aviso, frase e botão de ação)", () => {
    expect(DEFAULT_SHAPE).toMatchObject({ alertLines: 3, hasStatement: true, hasAction: true });
  });

  it("guarda por organização e ignora lixo", () => {
    localStorage.clear();
    writeShape("o1", { recentRows: 3, hasStatement: true });
    expect(readShape("o1")).toMatchObject({ recentRows: 3, hasStatement: true, whereRows: 5 });
    expect(readShape("o2").recentRows).toBe(5);
    localStorage.setItem("fincla:vg-shape:o3", JSON.stringify({ recentRows: "x", whereRows: 999 }));
    expect(readShape("o3")).toEqual(DEFAULT_SHAPE);
  });
});

describe("useSkeletonGate: a seção que remonta no meio da carga continua em esqueleto", () => {
  it("remontar em menos de 600 ms com o mesmo nome não reabre o 'blank' (o esqueleto não some e volta)", () => {
    const first = renderHook(() => useSkeletonGate(true, "sec-a"));
    act(() => { vi.advanceTimersByTime(200); });
    expect(first.result.current).toBe("skeleton");
    first.unmount(); // a casca de sessão sai e a página de verdade entra
    const second = renderHook(() => useSkeletonGate(true, "sec-a"));
    expect(second.result.current).toBe("skeleton");
  });

  it("a nova instância monta ANTES de a antiga sair (ordem do React): também continua em esqueleto", () => {
    const first = renderHook(() => useSkeletonGate(true, "sec-c"));
    act(() => { vi.advanceTimersByTime(200); });
    expect(first.result.current).toBe("skeleton");
    const second = renderHook(() => useSkeletonGate(true, "sec-c")); // a antiga ainda está montada
    expect(second.result.current).toBe("skeleton");
  });

  it("depois de 600 ms sem esqueleto na tela, recomeça do 'blank'", () => {
    const first = renderHook(() => useSkeletonGate(true, "sec-b"));
    act(() => { vi.advanceTimersByTime(200); });
    first.unmount();
    act(() => { vi.advanceTimersByTime(700); });
    const second = renderHook(() => useSkeletonGate(true, "sec-b"));
    expect(second.result.current).toBe("blank");
  });
});
