"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { EMAIL_PATTERN } from "@/lib/account";
import { ApiRequestError, apiFetch, describeError } from "@/lib/api/client";
import { Field } from "./field";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const doneRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (sent) doneRef.current?.focus();
  }, [sent]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const value = email.trim();
    if (!value) return setError("E-poçt ünvanını yaz.");
    if (!EMAIL_PATTERN.test(value)) return setError("E-poçt ünvanı ad@nümunə.az formatında olmalıdır.");
    setError(undefined);
    setFormError(undefined);
    setPending(true);
    try {
      await apiFetch("/api/accounts/forgot-password", { method: "POST", body: JSON.stringify({ email: value }) });
      setSent(true);
    } catch (failure) {
      if (failure instanceof ApiRequestError && failure.detail.status === 400) setError("Bu e-poçt ünvanı qəbul olunmadı.");
      else setFormError(describeError(failure));
    }
    setPending(false);
  }

  if (sent) {
    return (
      <div className="auth-card">
        <div className="auth-card__head">
          <h1 ref={doneRef} className="auth-card__title" tabIndex={-1}>Məktubu yoxla</h1>
          <p className="auth-card__lede">
            <strong className="auth-card__email">{email.trim()}</strong> ilə təsdiqlənmiş hesab varsa, ora parol bərpası keçidi göndərdik.
            Keçid 2 saat etibarlıdır. Məktub gəlməsə, spam qovluğuna bax.
          </p>
        </div>
        <Link href="/giris" className="button button--signal button--block">Girişə qayıt</Link>
        <button type="button" className="button button--glass button--block" onClick={() => setSent(false)}>Başqa ünvan yaz</button>
      </div>
    );
  }

  return (
    <div className="auth-card">
      <div className="auth-card__head">
        <h1 className="auth-card__title">Parolu bərpa et</h1>
        <p className="auth-card__lede">Hesabının e-poçtunu yaz, yeni parol qurmaq üçün keçid göndərək.</p>
      </div>
      {formError && <p className="auth-card__alert" role="alert">{formError}</p>}
      <form className="auth-form" onSubmit={submit} noValidate>
        <Field label="E-poçt" type="email" name="email" autoComplete="email" inputMode="email" placeholder="ad@nümunə.az"
          value={email} onChange={(event) => setEmail(event.target.value)} error={error} autoFocus />
        <button type="submit" className="button button--signal button--block" disabled={pending}>
          {pending ? "Göndərilir…" : "Bərpa keçidini göndər"}
        </button>
      </form>
      <p className="auth-card__switch">Parolu xatırladın? <Link href="/giris" className="text-link">Daxil ol</Link></p>
    </div>
  );
}
