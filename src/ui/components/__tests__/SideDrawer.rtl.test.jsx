/** @vitest-environment jsdom */

import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SideDrawer } from "../SideDrawer.jsx";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function open(props = {}) {
  const onClose = vi.fn();
  render(
    <SideDrawer title="Avisos de abril" testId="drawer" onClose={onClose} {...props}>
      <p>conteúdo</p>
    </SideDrawer>,
  );
  return onClose;
}

describe("SideDrawer — entrada e saída (P2)", () => {
  it("fundo e painel levam as classes de movimento; abre no estado 'open'", () => {
    open();
    const backdrop = screen.getByTestId("drawer-backdrop");
    expect(backdrop).toHaveClass("fincla-drawer-backdrop");
    expect(backdrop).toHaveAttribute("data-state", "open");
    expect(screen.getByTestId("drawer")).toHaveClass("fincla-drawer-panel");
  });

  it("Esc não fecha na hora: marca 'closing' e só chama onClose depois de 200 ms", () => {
    vi.useFakeTimers();
    const onClose = open();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId("drawer-backdrop")).toHaveAttribute("data-state", "closing");
    act(() => { vi.advanceTimersByTime(199); });
    expect(onClose).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Revisão de conjunto, achado 18: nos 200 ms da saída o painel não é mais alvo (um 2º clique em "Salvar" não dispara).
  it("durante a saída o painel deixa de receber toque; ao voltar ao estado aberto, volta a receber", () => {
    vi.useFakeTimers();
    open();
    expect(screen.getByTestId("drawer").style.pointerEvents).toBe("");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByTestId("drawer").style.pointerEvents).toBe("none");
  });

  it("✕ e clique no fundo saem do mesmo jeito; pedir duas vezes fecha uma vez só", () => {
    vi.useFakeTimers();
    const onClose = open();
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByTestId("drawer-backdrop"));
    act(() => { vi.advanceTimersByTime(400); });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("clicar dentro do painel não fecha", () => {
    vi.useFakeTimers();
    const onClose = open();
    fireEvent.click(screen.getByText("conteúdo"));
    act(() => { vi.advanceTimersByTime(400); });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("desmontar no meio da saída cancela o timer (nada de onClose depois)", () => {
    vi.useFakeTimers();
    const onClose = open();
    fireEvent.keyDown(document, { key: "Escape" });
    cleanup();
    act(() => { vi.advanceTimersByTime(400); });
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("SideDrawer — aparência de cartão (F-24)", () => {
  it("mostra o subtítulo logo abaixo do título e um ✕ de 40×40 com borda", () => {
    open({ appearance: "card", subtitle: "Toque num aviso para ver o detalhe" });
    expect(screen.getByRole("heading", { name: "Avisos de abril" })).toBeInTheDocument();
    expect(screen.getByText("Toque num aviso para ver o detalhe")).toBeInTheDocument();
    const close = screen.getByRole("button", { name: "Fechar" });
    expect(close.style.width).toBe("40px");
    expect(close.style.height).toBe("40px");
    expect(close.style.border).toContain("1px solid");
  });

  it("o painel é um cartão: borda, cantos de 16 px na esquerda e sombra", () => {
    open({ appearance: "card" });
    const panel = screen.getByTestId("drawer");
    expect(panel.style.borderRadius).toBe("16px 0 0 16px");
    expect(panel.style.border).toContain("1px solid");
    expect(panel.style.boxShadow).toContain("48px");
  });

  it("sem 'appearance' o painel segue sem cantos (exportação e outras gavetas não mudam)", () => {
    open();
    expect(screen.getByTestId("drawer").style.borderRadius).toBe("");
    expect(screen.queryByText("Toque num aviso para ver o detalhe")).toBeNull();
  });

  it("'hideHeader' tira o topo (o detalhe só tem '‹ Avisos'), mas o diálogo segue com nome", () => {
    open({ appearance: "card", hideHeader: true });
    expect(screen.queryByTestId("drawer-header")).toBeNull();
    expect(screen.getByRole("dialog", { name: "Avisos de abril" })).toBeInTheDocument();
  });
});

describe("SideDrawer — troca de visão", () => {
  it("ao trocar 'view' a rolagem do corpo volta ao topo", () => {
    const { rerender } = render(
      <SideDrawer title="t" testId="drawer" view="list" onClose={vi.fn()}><p>a</p></SideDrawer>,
    );
    const body = screen.getByTestId("drawer-body");
    body.scrollTop = 200;
    rerender(<SideDrawer title="t" testId="drawer" view="x" onClose={vi.fn()}><p>b</p></SideDrawer>);
    expect(body.scrollTop).toBe(0);
  });
});

describe("SideDrawer — onClose que não desmonta (voltar de uma prévia)", () => {
  it("com exitAnimation=false fecha na hora, sem marcar 'closing'", () => {
    const onClose = open({ exitAnimation: false });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("drawer-backdrop")).toHaveAttribute("data-state", "open");
  });

  it("se o painel segue montado depois do onClose, volta ao estado 'open' e pode fechar de novo", () => {
    vi.useFakeTimers();
    const onClose = open();
    fireEvent.keyDown(document, { key: "Escape" });
    act(() => { vi.advanceTimersByTime(200); });
    expect(screen.getByTestId("drawer-backdrop")).toHaveAttribute("data-state", "open");
    fireEvent.keyDown(document, { key: "Escape" });
    act(() => { vi.advanceTimersByTime(200); });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe("SideDrawer — ✕ de 44 (T93) e foco", () => {
  const closeBtn = () => screen.getByRole("button", { name: "Fechar" });
  it("closeSize={44} dá ao ✕ alvo de 44×44 na gaveta de cartão", () => {
    render(<SideDrawer title="Avisos" appearance="card" closeSize={44} onClose={() => {}}>x</SideDrawer>);
    expect([closeBtn().style.width, closeBtn().style.height]).toEqual(["44px", "44px"]);
  });
  it("closeSize={44} vale também no casco simples (alvo mínimo 44×44)", () => {
    render(<SideDrawer title="Avisos" closeSize={44} onClose={() => {}}>x</SideDrawer>);
    expect([closeBtn().style.minWidth, closeBtn().style.minHeight]).toEqual(["44px", "44px"]);
  });
  it("sem closeSize nada muda: card segue 40×40", () => {
    render(<SideDrawer title="Avisos" appearance="card" onClose={() => {}}>x</SideDrawer>);
    expect([closeBtn().style.width, closeBtn().style.height]).toEqual(["40px", "40px"]);
  });
  it("Esc fecha e devolve o foco ao gatilho", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    function Host() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>abrir</button>
          {open ? <SideDrawer title="T" onClose={() => { onClose(); setOpen(false); }}>x</SideDrawer> : null}
        </>
      );
    }
    render(<Host />);
    const trigger = screen.getByRole("button", { name: "abrir" });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog")).toHaveFocus();
    fireEvent.keyDown(document, { key: "Escape" });
    act(() => vi.advanceTimersByTime(200));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveFocus();
    vi.useRealTimers();
  });
  it("closeSize={44} vale no ✕ do casco `panel` (alvo mínimo 44×44); sem a prop o ✕ não tem mínimo", () => {
    const { unmount } = render(<SideDrawer title="Nova" appearance="panel" closeSize={44} onClose={() => {}}>x</SideDrawer>);
    expect([closeBtn().style.minWidth, closeBtn().style.minHeight]).toEqual(["44px", "44px"]);
    unmount();
    render(<SideDrawer title="Nova" appearance="panel" onClose={() => {}}>x</SideDrawer>);
    expect([closeBtn().style.minWidth, closeBtn().style.minHeight]).toEqual(["", ""]);
  });
});
