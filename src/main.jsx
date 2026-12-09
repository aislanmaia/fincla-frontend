import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./ui/app-shell.css";
import { startInstallPromptCapture } from "./pwa/installPrompt.js";
import { stripInstallability } from "./pwa/stripInstallability.js";

const isAdminHost = window.location.hostname === "admin.fincla.com" || import.meta.env.VITE_ADMIN_MODE === "true";
const root = createRoot(document.getElementById("root"));

if (isAdminHost) {
  stripInstallability();
  import("./admin/AdminApp.jsx").then(({ AdminApp }) => {
    root.render(<StrictMode><AdminApp /></StrictMode>);
  });
} else {
  Promise.all([
    import("@tanstack/react-router"),
    import("./ui/routing/finclaRouter.jsx"),
  ]).then(([{ RouterProvider }, { finclaRouter }]) => {
    root.render(<StrictMode><RouterProvider router={finclaRouter} /></StrictMode>);
  });

  // Convite "Entrar com Face ID" depois do login por senha (root próprio; fora do admin).
  import("./ui/features/passkeys/mountPasskeyOffer.jsx").then(({ mountPasskeyOffer }) => mountPasskeyOffer()).catch(() => {});

  // PWA (só app do usuário, nunca o admin). O convite de instalação é capturado já, antes de qualquer tela.
  startInstallPromptCapture();
  // Service worker + aviso de versão nova: só em build de produção (no `vite dev` não registra).
  // Com o kill switch (VITE_PWA_KILL_SWITCH=1, ver vite.config.ts) não registra: o sw.js publicado se autodestrói.
  if (import.meta.env.PROD && import.meta.env.VITE_PWA_KILL_SWITCH !== "1") import("./pwa/startPwa.jsx")
      .then(({ startPwa }) => startPwa())
      // Chunk do PWA não carregou (rede ruim, deploy no meio da sessão): o app segue sem SW nesta sessão.
      .catch(() => {});
}
