/**
 * R11 table rows (`clientAccountStrip.writeSurfaces.rtl.test.jsx`) for the "Carteira de Investimentos" area.
 *
 * Every portfolio write window is a `DialogFrame` (`features/portfolio/shared/CheckValueDialog.jsx`): it draws the strip
 * on the desktop window and on the phone full screen, and the phone sheet gets it from `BottomSheet writes="change"`.
 * Ids: `portfolio-dialog-desktop`, `portfolio-dialog-mobile-screen`, `portfolio-dialog-mobile-sheet`.
 */

export const WRITERS = {
  // Check today's value (E13/E14): desktop window or phone full screen.
  "features/portfolio/shared/CheckValueDialog.jsx": { strip: ["portfolio-dialog-desktop", "portfolio-dialog-mobile-screen"] },
  // Answer a past month / declare money in or out (E15/E16): desktop window or phone sheet.
  "features/portfolio/shared/PastFlowAnswerDialog.jsx": { strip: ["portfolio-dialog-desktop", "portfolio-dialog-mobile-sheet"] },
  // Create flows: a `CreateShell` (window on the desktop; on the phone it draws the strip itself, under the question),
  // "Conferir valor" at the end is a `DialogFrame`, and the excess-source question (`ExcessSourceDialog`) is a sheet on the phone.
  "features/portfolio/create/CompleteCreateFlow.jsx": { strip: ["debt-create-desktop", "debt-create-mobile", "portfolio-dialog-desktop", "portfolio-dialog-mobile-screen", "portfolio-dialog-mobile-sheet"] },
  "features/portfolio/create/EditCreateFlow.jsx": { strip: ["debt-create-desktop", "debt-create-mobile"] },
  "features/portfolio/create/QuickCreateFlow.jsx": { strip: ["debt-create-desktop", "debt-create-mobile"] },
  // "Dinheiro parado": its own `IdleShell` draws the strip (window and phone page), then "Conferir valor".
  "features/portfolio/create/IdleDeclarationFlow.jsx": { strip: ["portfolio-idle-desktop", "portfolio-idle-mobile", "portfolio-dialog-desktop", "portfolio-dialog-mobile-screen", "portfolio-dialog-mobile-sheet"] },
  "features/portfolio/create/CompletePreview.jsx": { readonly: "POST /investments/positions/preview only computes the preview; nothing is saved" },
  // Detail: "Excluir" is a `ConfirmShell`; the value sheet is a `DialogFrame` sheet.
  "features/portfolio/detail/InvestmentDetailScreen.jsx": { strip: ["confirm-shell-desktop", "confirm-shell-mobile"] },
  "features/portfolio/detail/PositionValueSheet.jsx": { strip: ["portfolio-dialog-desktop", "portfolio-dialog-mobile-sheet"] },
  // Home: hiding the detail invite is one click with Desfazer; the check and answer windows are the shared dialogs;
  // the snoozed-alerts drawer/sheet ("Trazer de volta") and the phone snooze sheet draw the strip.
  // `SnoozedAlertsPanel` and `SnoozeMenu` take callbacks (no write symbol of their own): the write enters through `useAlertActions` in the host, so they have no row.
  "features/portfolio/home/PortfolioHomeScreen.jsx": { strip: ["portfolio-check-value", "portfolio-past-flow", "portfolio-snoozed-desktop", "portfolio-snoozed-mobile", "portfolio-snooze-menu-mobile"] },
  // The check page draws the strip itself (proven in its own test) and answers through the shared dialogs.
  "pages/PortfolioCheckPage.jsx": { strip: ["portfolio-check-page", "portfolio-dialog-desktop", "portfolio-past-flow"] },
  // Income conversion in the transaction detail: "Converter" / "Manter" are one click with Desfazer.
  "features/portfolio/conversion/ConversionInvite.jsx": { exempt: "one click, covered by the top band" },
  // Suggestions. The consultant suggests in a `DialogFrame`; the client answers ("Fiz", "Dispensar"), which the client view hides.
  "features/portfolio/suggestions/SuggestFormDialog.jsx": { strip: ["portfolio-dialog-desktop", "portfolio-dialog-mobile-screen"] },
  "features/portfolio/suggestions/SuggestionDoneDialog.jsx": { exempt: "only SuggestionsSection opens it, and it turns the buttons off in the client view (canAnswer = !clientView.isClientView)" },
  "features/portfolio/suggestions/SuggestionsSection.jsx": { exempt: "the answer buttons are off in the client view (canAnswer = !isClientView)" },
  "features/portfolio/suggestions/ConsultantSuggestionsList.jsx": { exempt: "\"Retirar\" writes to the client's account, one click with Desfazer, in the client's investments tab of the consultant area (outside the client view shell); listed in ONE_CLICK_ACTIONS" },
};
