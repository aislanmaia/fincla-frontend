// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { smallTouchTargets } from "../../../test/touchTargets.js";
import { MobileTopBar, TOP_SAFE_AREA } from "../MobileTopBar.jsx";

afterEach(cleanup);

function scroller(top = 0) {
  const el = document.createElement("div");
  el.scrollTo = vi.fn();
  Object.defineProperty(el, "scrollTop", { value: top, writable: true, configurable: true });
  return el;
}
const scrollTo = (el, top) => act(() => { el.scrollTop = top; el.dispatchEvent(new Event("scroll")); });
const INNER_COLUMNS = "minmax(max-content, 1fr) minmax(0, max-content) minmax(max-content, 1fr)"; // sides = their content at least, the rest split equally: the title is centred when it fits
const bar = () => screen.getByTestId("mobile-top-bar");

describe("<MobileTopBar> main screen", () => {
  it("starts hidden (the large title is the page's own) and shows the 44 px compact bar with the title after scrolling", () => {
    const el = scroller();
    render(<MobileTopBar config={{ kind: "main", title: "Início" }} scrollEl={el} />);
    expect(bar()).toHaveAttribute("data-compact", "false");
    expect(bar()).toHaveAttribute("aria-hidden", "true");
    scrollTo(el, 80);
    expect(bar()).toHaveAttribute("data-compact", "true");
    expect(bar()).not.toHaveAttribute("aria-hidden");
    expect(screen.getByText("Início")).toBeInTheDocument();
    expect(screen.getByTestId("mobile-top-bar-row").style.height).toBe("44px");
    expect(screen.getByText("Início").style.fontSize).toBe("17px");
    scrollTo(el, 0);
    expect(bar()).toHaveAttribute("data-compact", "false");
  });

  it("reserves only the device-reported inset above the bar (no 47 px floor)", () => {
    render(<MobileTopBar config={{ kind: "main", title: "Início" }} scrollEl={scroller(100)} />);
    // O jsdom descarta `max()`/`env()`; a medida vale no navegador (conferida na captura).
    expect(TOP_SAFE_AREA).toBe("env(safe-area-inset-top, 0px)");
    expect(TOP_SAFE_AREA).not.toMatch(/47|max\(/);
    expect(screen.getByTestId("mobile-top-bar").style.top).toBe("0px");
    expect(screen.getByTestId("mobile-top-bar-safe")).toBeInTheDocument();
  });

  it("tapping the bar scrolls back to the top", () => {
    const el = scroller(300);
    render(<MobileTopBar config={{ kind: "main", title: "Início" }} scrollEl={el} />);
    scrollTo(el, 300);
    fireEvent.click(screen.getByTestId("mobile-top-bar-row"));
    expect(el.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
  });

  it("has no + and no avatar, and no buttons at all on a main screen", () => {
    render(<MobileTopBar config={{ kind: "main", title: "Início" }} scrollEl={scroller(100)} user={{ first_name: "Maria", last_name: "Silva" }} />);
    expect(screen.queryAllByRole("button")).toEqual([]);
    expect(screen.queryByText("MS")).toBeNull();
  });
});

describe("<MobileTopBar> main screen with page actions", () => {
  it("shows ⋯ on the right of the compact bar when the page registered actions", () => {
    const el = scroller();
    render(<MobileTopBar config={{ kind: "main", title: "Transações" }} scrollEl={el} menuActions={[{ key: "g", label: "Agrupar por data", onRun: vi.fn() }]} />);
    scrollTo(el, 80);
    expect(screen.getByRole("button", { name: "Mais ações" })).toBeInTheDocument();
  });
});

describe("<MobileTopBar> inner screen", () => {
  const run = vi.fn();
  const config = { kind: "inner", title: "Fatura", back: { label: "Cartões", run } };

  it("is compact from the start, with a 44x44 back button named by the screen above and the title in the center", () => {
    render(<MobileTopBar config={config} scrollEl={scroller()} />);
    expect(bar()).toHaveAttribute("data-compact", "true");
    const back = screen.getByRole("button", { name: /Cartões/ });
    expect(back.style.height).toBe("44px");
    expect(Number.parseFloat(back.style.minWidth)).toBeGreaterThanOrEqual(44);
    fireEvent.click(back);
    expect(run).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Fatura")).toBeInTheDocument();
  });

  it("shows ⋯ only when the screen registered actions, and each action runs", () => {
    const run = vi.fn();
    const { rerender } = render(<MobileTopBar config={config} scrollEl={scroller()} menuActions={[]} />);
    expect(screen.queryByRole("button", { name: "Mais ações" })).toBeNull();
    rerender(<MobileTopBar config={config} scrollEl={scroller()} menuActions={[{ key: "x", label: "Editar cartão", onRun: run }]} />);
    const more = screen.getByRole("button", { name: "Mais ações" });
    expect(more.style.width).toBe("44px");
    fireEvent.click(more);
    fireEvent.click(screen.getByRole("menuitem", { name: "Editar cartão" }));
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("the ⋯ menu: focus enters the first action, Esc and a tap outside close it, and focus returns to ⋯", () => {
    const actions = [{ key: "a", label: "Editar cartão", onRun: vi.fn() }, { key: "b", label: "Exportar", onRun: vi.fn() }];
    render(<div><button type="button">fora</button><MobileTopBar config={config} scrollEl={scroller()} menuActions={actions} /></div>);
    const more = screen.getByRole("button", { name: "Mais ações" });
    fireEvent.click(more);
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Editar cartão" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(more);
    fireEvent.click(more);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    // O toque fora cai na camada transparente do AnchoredMenu (acima da tela), não no que está embaixo.
    const underneath = vi.fn();
    document.addEventListener("click", underneath);
    fireEvent.click(screen.getByTestId("anchored-menu-backdrop"));
    document.removeEventListener("click", underneath);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(underneath).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(more);
  });

  it("the ⋯ menu is the shared AnchoredMenu: portaled to body, controlled by the button, closes on a wheel gesture", () => {
    render(<MobileTopBar config={config} scrollEl={scroller()} menuActions={[{ key: "a", label: "Editar cartão", onRun: vi.fn() }]} />);
    const more = screen.getByRole("button", { name: "Mais ações" });
    fireEvent.click(more);
    const menu = screen.getByRole("menu");
    expect(menu.parentElement.parentElement).toBe(document.body);
    expect(more).toHaveAttribute("aria-controls", menu.id);
    fireEvent.wheel(screen.getByTestId("anchored-menu-backdrop"));
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("every control in the bar is at least 44 px", () => {
    render(<MobileTopBar config={config} scrollEl={scroller()} menuActions={[{ key: "x", label: "Editar", onRun: vi.fn() }]} />);
    expect(smallTouchTargets(bar())).toEqual([]);
  });
});

describe("<MobileTopBar> selection mode", () => {
  it("shows Cancelar · N selecionados · Concluir, always visible, even on a main screen at the top", () => {
    const onCancel = vi.fn();
    const onDone = vi.fn();
    render(<MobileTopBar config={{ kind: "main", title: "Transações" }} scrollEl={scroller()} selection={{ count: 2, onCancel, onDone }} />);
    expect(bar()).toHaveAttribute("data-compact", "true");
    expect(screen.getByText("2 selecionados")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    fireEvent.click(screen.getByRole("button", { name: "Concluir" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("uses the singular for one", () => {
    render(<MobileTopBar config={{ kind: "main", title: "Transações" }} scrollEl={scroller()} selection={{ count: 1, onCancel: vi.fn(), onDone: vi.fn() }} />);
    expect(screen.getByText("1 selecionado")).toBeInTheDocument();
  });
});

describe("<MobileTopBar> registered pieces", () => {
  it("the title and the back label come from what the screen registered (card name in the center)", () => {
    const run = vi.fn();
    render(<MobileTopBar config={{ kind: "inner", title: "Principal ••4821", back: { label: "Cartões", run } }} scrollEl={scroller()} />);
    expect(screen.getByText("Principal ••4821")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Cartões/ }));
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("card title: the name is the elastic piece (ellipsis) and the final stays whole, so only the name is ever cut (BUG-18); token gap of 8 px between the columns", () => {
    render(<MobileTopBar config={{ kind: "inner", title: "Principal ••4821", titleLast4: "4821", swatch: "#7C3AED", back: { label: "Cartões", run: vi.fn() } }} scrollEl={scroller(100)} />);
    const row = screen.getByTestId("mobile-top-bar-row");
    expect(row.style.columnGap).toBe("8px");
    expect(row.style.gridTemplateColumns).toBe(INNER_COLUMNS); // centred on the screen when it fits; the middle only shrinks when the room ends
    const name = screen.getByText("Principal");
    const tail = screen.getByText("••4821");
    expect(name.style.flex).toBe("0 1 auto");
    expect(name.style.minWidth).toBe("0px");
    expect(name.style.textOverflow).toBe("ellipsis");
    expect(tail.style.flex).toBe("0 0 auto");
    expect(tail.style.textOverflow).toBe("");
    expect(screen.getByTestId("top-bar-swatch").style.flex).toBe("0 0 auto");
  });

  it("card screen with a short title: same centred grid, name and final in separate pieces", () => {
    render(<MobileTopBar config={{ kind: "inner", title: "Loja ••7710", titleLast4: "7710", swatch: "#D97706", back: { label: "Cartões", run: vi.fn() } }} scrollEl={scroller(100)} />);
    expect(screen.getByTestId("mobile-top-bar-row").style.gridTemplateColumns).toBe(INNER_COLUMNS);
    expect(screen.getByText("Loja").style.flex).toBe("0 1 auto");
    expect(screen.getByText("••7710").style.flex).toBe("0 0 auto");
  });

  it("account reconcile screen (/accounts/:id/reconcile): the same centred grid, a single elastic title", () => {
    render(<MobileTopBar config={{ kind: "inner", title: "Conciliar extrato", back: { label: "Contas", run: vi.fn() } }} scrollEl={scroller(100)} />);
    expect(screen.getByTestId("mobile-top-bar-row").style.gridTemplateColumns).toBe(INNER_COLUMNS);
    expect(screen.getByText("Conciliar extrato").style.textOverflow).toBe("ellipsis");
  });

  it("a long card name is the piece that gives way: ellipsis on the name, the final whole", () => {
    render(<MobileTopBar config={{ kind: "inner", title: "Cartão Empresa Loja ••4821", titleLast4: "4821", swatch: "#7C3AED", back: { label: "Cartões", run: vi.fn() } }} scrollEl={scroller(100)} />);
    const name = screen.getByText("Cartão Empresa Loja");
    expect(name.style.textOverflow).toBe("ellipsis");
    expect(name.style.overflow).toBe("hidden");
    expect(screen.getByText("••4821").style.flex).toBe("0 0 auto");
  });

  it("a title without a final stays one elastic piece", () => {
    render(<MobileTopBar config={{ kind: "inner", title: "Fatura", back: { label: "Cartões", run: vi.fn() } }} scrollEl={scroller(100)} />);
    expect(screen.getByText("Fatura").style.textOverflow).toBe("ellipsis");
  });
});
