// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BottomTabBar } from "../../ui/layouts/BottomTabBar.jsx";
import { smallTouchTargets } from "../../test/touchTargets.js";
import { resetInstallPromptForTests, startInstallPromptCapture } from "../installPrompt.js";

let clientView = { isClientView: false };
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
vi.mock("../../ui/features/clientView/clientViewContext.js", async (orig) => ({ ...(await orig()), useClientView: () => clientView }));

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.6367.88 Mobile/15E148 Safari/604.1";
const IPHONE_INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";

function env({ ua, touch = 5, standalone = false, navStandalone }) {
  Object.defineProperty(navigator, "userAgent", { value: ua, configurable: true });
  Object.defineProperty(navigator, "maxTouchPoints", { value: touch, configurable: true });
  Object.defineProperty(navigator, "standalone", { value: navStandalone, configurable: true });
  window.matchMedia = (q) => ({ matches: q.includes("standalone") ? standalone : false, addEventListener() {}, removeEventListener() {}, media: q });
}
function fireInstallPrompt() {
  const event = new Event("beforeinstallprompt", { cancelable: true });
  event.prompt = vi.fn().mockResolvedValue(undefined);
  event.userChoice = Promise.resolve({ outcome: "accepted" });
  act(() => { window.dispatchEvent(event); });
  return event;
}
const openMore = () => {
  render(<BottomTabBar page="dashboard" onNav={vi.fn()} onNew={vi.fn()} user={{ first_name: "Rafael" }} />);
  fireEvent.click(screen.getByRole("button", { name: "Mais" }));
};

beforeEach(() => { clientView = { isClientView: false }; startInstallPromptCapture(); });
afterEach(() => { cleanup(); resetInstallPromptForTests(); });

describe("Mais: Instalar o Fincla", () => {
  it("is hidden on a platform that cannot install (Android without prompt)", () => {
    env({ ua: ANDROID });
    openMore();
    expect(screen.queryByText("Instalar o Fincla")).toBeNull();
  });

  it("is hidden when already running installed", () => {
    env({ ua: IPHONE, navStandalone: true });
    openMore();
    expect(screen.queryByText("Instalar o Fincla")).toBeNull();
    cleanup();
    env({ ua: ANDROID, standalone: true });
    fireInstallPrompt();
    openMore();
    expect(screen.queryByText("Instalar o Fincla")).toBeNull();
  });

  it("is hidden in client view", () => {
    env({ ua: IPHONE });
    clientView = { isClientView: true };
    openMore();
    expect(screen.queryByText("Instalar o Fincla")).toBeNull();
  });

  it("iOS Safari: shows the row and the numbered steps", () => {
    env({ ua: IPHONE });
    openMore();
    fireEvent.click(screen.getByText("Instalar o Fincla"));
    const sheet = screen.getByRole("dialog", { name: "Instalar o Fincla" });
    expect(sheet).toHaveTextContent("Toque em Compartilhar");
    expect(sheet).toHaveTextContent("na barra do Safari");
    expect(sheet).toHaveTextContent("Escolha “Adicionar à Tela de Início”");
    expect(sheet).toHaveTextContent("Toque em “Adicionar”");
    expect(sheet).toHaveTextContent("Se aparecer “Abrir como App Web”, deixe ligado");
    expect(sheet).toHaveTextContent("entre na sua conta uma vez");
    expect(screen.queryByRole("button", { name: "Instalar" })).toBeNull();
    expect(smallTouchTargets(sheet)).toEqual([]);
  });

  it("iOS Chrome: steps say 'no menu do navegador'", () => {
    env({ ua: IPHONE_CHROME });
    openMore();
    fireEvent.click(screen.getByText("Instalar o Fincla"));
    const sheet = screen.getByRole("dialog", { name: "Instalar o Fincla" });
    expect(sheet).toHaveTextContent("Toque em Compartilhar no menu do navegador");
    expect(sheet).not.toHaveTextContent("barra do Safari");
  });

  it("iOS in-app webview: row hidden", () => {
    env({ ua: IPHONE_INSTAGRAM });
    openMore();
    expect(screen.queryByText("Instalar o Fincla")).toBeNull();
  });

  it("Android with captured prompt: shows the row, Instalar calls prompt(), and preventDefault was applied", async () => {
    env({ ua: ANDROID });
    const event = fireInstallPrompt();
    expect(event.defaultPrevented).toBe(true);
    openMore();
    fireEvent.click(screen.getByText("Instalar o Fincla"));
    const sheet = screen.getByRole("dialog", { name: "Instalar o Fincla" });
    expect(sheet).toHaveTextContent("Abre direto da tela inicial, em tela cheia, sem a barra do navegador.");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Instalar" })); });
    expect(event.prompt).toHaveBeenCalledTimes(1);
  });

  it("hides the row after appinstalled", () => {
    env({ ua: ANDROID });
    fireInstallPrompt();
    openMore();
    expect(screen.getByText("Instalar o Fincla")).toBeInTheDocument();
    act(() => { window.dispatchEvent(new Event("appinstalled")); });
    expect(screen.queryByText("Instalar o Fincla")).toBeNull();
  });

  it("keeps the UI stable while the native dialog is open: the row only goes away after userChoice", async () => {
    env({ ua: ANDROID });
    let choose;
    const event = new Event("beforeinstallprompt", { cancelable: true });
    event.prompt = vi.fn().mockResolvedValue(undefined);
    event.userChoice = new Promise((r) => { choose = r; });
    act(() => { window.dispatchEvent(event); });
    openMore();
    fireEvent.click(screen.getByText("Instalar o Fincla"));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Instalar" })); });
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog", { name: "Instalar o Fincla" })).toBeInTheDocument();
    await act(async () => { choose({ outcome: "accepted" }); });
  });
});
