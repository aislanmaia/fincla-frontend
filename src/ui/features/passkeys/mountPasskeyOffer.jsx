import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { PasskeyOffer } from "./PasskeyOffer.jsx";

/** Monta o convite num root próprio (fora do App), como o aviso de versão nova do PWA. */
export function mountPasskeyOffer() {
  const container = document.createElement("div");
  container.id = "passkey-offer-root";
  document.body.appendChild(container);
  createRoot(container).render(<StrictMode><PasskeyOffer /></StrictMode>);
}
