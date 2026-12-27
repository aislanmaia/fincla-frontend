import { useEffect, useState } from "react";

import { AccessReviewDialog } from "./AccessReviewDialog.jsx";
import { consumePendingAccessReview } from "./accessReviewPending.js";

/** Depois do login: se este aparelho tem um aviso pendente (senha recuperada pelo e-mail), abre a revisão e apaga o aviso. */
export function PendingAccessReview({ user }) {
  const [open, setOpen] = useState(false);
  const userId = user?.id ?? null;
  useEffect(() => {
    if (userId && consumePendingAccessReview()) setOpen(true);
  }, [userId]);
  return open ? <AccessReviewDialog user={user} onClose={() => setOpen(false)} /> : null;
}
