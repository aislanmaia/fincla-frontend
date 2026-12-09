import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { registerPwa } from "./registerPwa.js";
import { UpdatePrompt } from "./UpdatePrompt.jsx";

/** Registra o service worker e monta o aviso de versão nova num root próprio (fora do App). */
export function startPwa() {
  const container = document.createElement("div");
  container.id = "pwa-root";
  document.body.appendChild(container);
  createRoot(container).render(<StrictMode><UpdatePrompt /></StrictMode>);
  registerPwa();
}
