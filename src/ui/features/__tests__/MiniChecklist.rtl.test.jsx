// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

afterEach(cleanup);
import { MiniChecklist } from "../shellExtras.jsx";

// jsdom does no layout; the real check is a 390px browser screenshot (2/3 renders like 1/3: title on top,
// one item per line). This pins what makes it so: the item list needs 260px or it drops to its own line,
// instead of a bare flex:1 that let done items squeeze into a narrow column beside the title.
it("gives the first-steps items a 260px basis so they wrap below the title on a phone", () => {
  render(<MiniChecklist onboardingData={{}} completedTx completedBudget={false} onDismiss={vi.fn()} onNav={vi.fn()} />);
  const items = screen.getByTestId("first-steps-items");
  expect(items.style.flex).toBe("1 1 260px");
  expect(items.style.minWidth).toBe("0px");
  expect(screen.getByText("2/3")).toBeTruthy();
});

// SPEC 13b 4.1: no celular "Criar →" e o "✕" tocam 44 px sem mudar o que se vê; no computador ficam como estavam.
it("no celular os botões 'Criar →' e '✕' têm 44 px de toque", () => {
  render(<MiniChecklist onboardingData={{}} completedTx completedBudget={false} onDismiss={vi.fn()} onNav={vi.fn()} isMobile />);
  const criar = screen.getByRole("button", { name: "Criar →" });
  const fechar = screen.getByRole("button", { name: "✕" });
  expect(criar.style.minHeight).toBe("44px");
  expect(fechar.style.height).toBe("44px");
  expect(fechar.style.width).toBe("44px");
});

it("no computador não muda: sem altura mínima de toque", () => {
  render(<MiniChecklist onboardingData={{}} completedTx completedBudget={false} onDismiss={vi.fn()} onNav={vi.fn()} isMobile={false} />);
  expect(screen.getByRole("button", { name: "Criar →" }).style.minHeight).toBe("");
  expect(screen.getByRole("button", { name: "✕" }).style.height).toBe("");
});

