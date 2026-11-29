import React from "react";
import { InvoicesCard } from "./InvoicesCard.jsx";

/** Encaixe provisório do card na página; o pacote 5 o move para `slots.invoices`. */
export function InvoicesSection({ vm }) {
  return <InvoicesCard vm={vm} />;
}
