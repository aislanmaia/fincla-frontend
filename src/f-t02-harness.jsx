// TEMPORARY measurement harness for FE-T02 (never committed).
import React from "react";
import { createRoot } from "react-dom/client";
import { installHttp, ok } from "./ui/features/cards/model/hooks/__tests__/httpDouble.js";
import { ArchiveCardDialog } from "./ui/features/cardHome/archive/ArchiveCardDialog.jsx";
import { DeleteCardDialog } from "./ui/features/cardHome/archive/DeleteCardDialog.jsx";
import { ArchivedCardsPanel } from "./ui/features/cardHome/archive/ArchivedCardsPanel.jsx";
const money = (a) => ({ amount: Number(a).toFixed(2), currency: "BRL" });
const row = (year, month, status, extra = {}) => ({ year, month, month_name: "x", total_amount: money(500), status, due_date: `${year}-${String(month + 1).padStart(2, "0")}-07`, is_overdue: false, items_count: 3, invoice_id: 100 + month, ...extra });
const HIST = { 5: [row(2026, 10, "paid", { paid_date: "2026-11-27" })], 6: [row(2026, 8, "paid", { paid_date: "2026-09-30" })] };
installHttp([{ match: /\/credit-cards\/(\d+)\/invoices\/history$/, reply: (call) => ok({ monthly_data: HIST[Number(call.path.match(/credit-cards\/(\d+)/)[1])] ?? [] }) }]);
const TRAVEL = { id: 5, description: "Travel", brand: "Visa", last4: "1093", currency: "BRL", color: "#2563EB", closing_day: 30, due_day: 7, archived_at: "2026-11-28T15:00:00Z" };
const LONG = { id: 6, description: "Cartão Corporativo Viagens Internacionais", brand: "Visa", last4: "9087", currency: "BRL", color: "#0F766E", closing_day: 30, due_day: 7, archived_at: "2026-09-02T15:00:00Z" };
const q = new URLSearchParams(location.search); const m = q.get("m") === "1"; const v = q.get("v");
const counts = async () => ({ invoices_count: 14, purchases_count: 212 });
const ok2 = async () => ({ ok: true });
createRoot(document.getElementById("root")).render(
  v === "archive" ? <ArchiveCardDialog card={TRAVEL} loadCounts={counts} isMobile={m} pendingInvoice={q.get("p") ? { month: 11, totalCents: 116518 } : null} onConfirm={ok2} onClose={() => {}} />
  : v === "delete" ? <DeleteCardDialog card={TRAVEL} loadCounts={counts} isMobile={m} onConfirm={ok2} onArchiveInstead={() => {}} onClose={() => {}} />
  : <ArchivedCardsPanel organizationId="o1" cards={[TRAVEL, LONG]} today="2026-12-02" isMobile={m} onUnarchive={ok2} onOpenCard={() => {}} onClose={() => {}} />);
