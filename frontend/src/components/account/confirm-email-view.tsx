"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { takeLinkFragment } from "@/lib/account";
import { ApiRequestError, apiFetch, describeError } from "@/lib/api/client";
import { ResendConfirmation } from "./resend-confirmation";

type State = { kind: "checking" } | { kind: "done" } | { kind: "invalid"; missing: boolean } | { kind: "error"; message: string };

/** Opened from the confirmation email: sends the link's id and token to the API once. */
export function ConfirmEmailView() {
  const [state, setState] = useState<State>({ kind: "checking" });
  const started = useRef(false);
  const link = useRef<{ id: string; token: string } | null>(null);
  const headRef = useRef<HTMLHeadingElement>(null);

  // The token only lives in memory once read, so a retry reuses it instead of reloading.
  const send = useCallback(() => {
    if (!link.current) return;
    setState({ kind: "checking" });
    apiFetch("/api/accounts/confirm-email", { method: "POST", body: JSON.stringify(link.current) })
      .then(() => setState({ kind: "done" }))
      .catch((failure) => setState(failure instanceof ApiRequestError && failure.detail.status === 400
        ? { kind: "invalid", missing: false }
        : { kind: "error", message: describeError(failure) }));
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    link.current = takeLinkFragment();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (link.current) send();
    else setState({ kind: "invalid", missing: true });
  }, [send]);

  useEffect(() => {
    if (state.kind !== "checking") headRef.current?.focus();
  }, [state.kind]);

  if (state.kind === "checking") {
    return (
      <div className="auth-card">
        <h1 className="auth-card__title">E-poçt yoxlanılır…</h1>
        <p className="auth-card__lede" role="status">Təsdiq keçidini serverə göndəririk.</p>
      </div>
    );
  }

  if (state.kind === "done") {
    return (
      <div className="auth-card">
        <h1 ref={headRef} className="auth-card__title" tabIndex={-1}>E-poçt təsdiqləndi</h1>
        <p className="auth-card__lede">Hesabın hazırdır. İndi daxil olub sifariş verə bilərsən.</p>
        <Link href="/giris" className="button button--signal button--block">Daxil ol</Link>
      </div>
    );
  }

  return (
    <div className="auth-card">
      <div className="auth-card__head">
        <h1 ref={headRef} className="auth-card__title" tabIndex={-1}>
          {state.kind === "error" ? "Təsdiq tamamlanmadı" : state.kind === "invalid" && state.missing ? "Təsdiq keçidi lazımdır" : "Keçid etibarsızdır"}
        </h1>
        <p className="auth-card__lede">
          {state.kind === "error"
            ? state.message
            : state.missing
              ? "Bu səhifə e-poçtla gələn təsdiq keçidi ilə açılır. Keçidi itirmisənsə, yenisini istə."
              : "Keçidin vaxtı bitib və ya o artıq istifadə olunub. E-poçtunu yaz, yeni keçid göndərək."}
        </p>
      </div>
      {state.kind === "error" ? (
        <button type="button" className="button button--signal button--block" onClick={send}>Yenidən cəhd et</button>
      ) : (
        <ResendConfirmation />
      )}
      <p className="auth-card__switch">E-poçtun artıq təsdiqlənib? <Link href="/giris" className="text-link">Daxil ol</Link></p>
    </div>
  );
}
