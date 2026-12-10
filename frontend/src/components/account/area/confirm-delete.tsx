"use client";

import { useState } from "react";

/** Inline "are you sure" row that replaces an item's actions before a delete. */
export function ConfirmDelete({ question, onConfirm, onCancel }: {
  question: string;
  onConfirm: () => Promise<void>;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);

  return (
    <div className="acct-confirm" role="group" aria-label={question}>
      <p>{question}</p>
      <div className="acct-confirm__actions">
        <button
          type="button"
          className="acct-action acct-action--danger"
          disabled={busy}
          onClick={async () => { setBusy(true); await onConfirm(); }}
        >
          {busy ? "Silinir…" : "Bəli, sil"}
        </button>
        {/* Focus lands on the safe choice, so a stray Enter keeps the item. */}
        <button type="button" className="acct-action" onClick={onCancel} disabled={busy} autoFocus>Silmə</button>
      </div>
    </div>
  );
}
