"use client";

import { useEffect, useState, type FormEvent } from "react";
import { EMAIL_PATTERN } from "@/lib/account";
import { ApiRequestError, apiFetch, describeError } from "@/lib/api/client";
import { Field } from "./field";

const COOLDOWN = 60;

/**
 * Sends the confirmation email again. With a known address it is a single
 * button; otherwise it asks for the address first. The API answers the same
 * way for any address, so the message never reveals whether an account exists.
 */
export function ResendConfirmation({ email: knownEmail }: { email?: string }) {
  const [email, setEmail] = useState(knownEmail ?? "");
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<string>();
  const [pending, setPending] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || wait > 0) return;
    const value = email.trim();
    if (!EMAIL_PATTERN.test(value)) {
      setError("E-poçt ünvanı ad@nümunə.az formatında olmalıdır.");
      return;
    }
    setError(undefined);
    setPending(true);
    try {
      await apiFetch("/api/accounts/resend-confirmation", { method: "POST", body: JSON.stringify({ email: value }) });
      setStatus("Hesab hələ təsdiqlənməyibsə, yeni keçid göndərdik. Spam qovluğuna da bax.");
      setWait(COOLDOWN);
    } catch (failure) {
      setStatus(failure instanceof ApiRequestError && failure.detail.status === 400 ? "E-poçt ünvanı qəbul olunmadı." : describeError(failure));
    }
    setPending(false);
  }

  return (
    <form className="auth-form resend" onSubmit={submit} noValidate>
      {!knownEmail && (
        <Field label="E-poçt" type="email" name="email" autoComplete="email" placeholder="ad@nümunə.az"
          value={email} onChange={(event) => setEmail(event.target.value)} error={error} />
      )}
      <button type="submit" className="button button--glass button--block" disabled={pending || wait > 0}>
        {pending ? "Göndərilir…" : wait > 0 ? `Yenidən göndərmək üçün ${wait} san.` : "Təsdiq keçidini yenidən göndər"}
      </button>
      {status && <p className="resend__status" role="status">{status}</p>}
    </form>
  );
}
