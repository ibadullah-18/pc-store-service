"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { passwordError, passwordHint, takeLinkFragment } from "@/lib/account";
import { ApiRequestError, apiFetch, describeError } from "@/lib/api/client";
import { Field } from "./field";

type LinkParams = { id: string; token: string } | null;
type Errors = { password?: string; repeat?: string; form?: string };

export function ResetPasswordForm() {
  // undefined: not read yet; null: the page was opened without a link.
  const [link, setLink] = useState<LinkParams | undefined>(undefined);
  const taken = useRef<LinkParams | undefined>(undefined);
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const [state, setState] = useState<"form" | "done" | "expired">("form");
  const headRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    // The fragment is read once: it is removed from the address bar right away.
    if (taken.current === undefined) taken.current = takeLinkFragment();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLink(taken.current);
  }, []);

  useEffect(() => {
    if (state !== "form") headRef.current?.focus();
  }, [state]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !link) return;
    const found: Errors = {};
    const bad = passwordError(password);
    if (bad) found.password = bad;
    if (!found.password && repeat !== password) found.repeat = "Parollar eyni deyil.";
    setErrors(found);
    if (found.password || found.repeat) return;

    setPending(true);
    try {
      await apiFetch("/api/accounts/reset-password", { method: "POST", body: JSON.stringify({ ...link, password }) });
      setState("done");
    } catch (failure) {
      if (failure instanceof ApiRequestError && failure.detail.status === 400) setState("expired");
      else setErrors({ form: describeError(failure) });
    }
    setPending(false);
  }

  if (link === undefined) return <div className="auth-card auth-card--loading" aria-hidden="true" />;

  if (state === "done") {
    return (
      <div className="auth-card">
        <h1 ref={headRef} className="auth-card__title" tabIndex={-1}>Parol yeniləndi</h1>
        <p className="auth-card__lede">Yeni parolla hesabına daxil ola bilərsən.</p>
        <Link href="/giris" className="button button--signal button--block">Daxil ol</Link>
      </div>
    );
  }

  if (!link || state === "expired") {
    return (
      <div className="auth-card">
        <h1 ref={headRef} className="auth-card__title" tabIndex={-1}>{link ? "Keçidin vaxtı bitib" : "Bərpa keçidi lazımdır"}</h1>
        <p className="auth-card__lede">
          {link
            ? "Bu bərpa keçidi artıq istifadə olunub və ya 2 saatlıq müddəti bitib. Yeni keçid istə."
            : "Bu səhifə e-poçtla gələn bərpa keçidi ilə açılır. Keçid yoxdursa, yenisini istə."}
        </p>
        <Link href="/parolu-unutdum" className="button button--signal button--block">Yeni keçid istə</Link>
      </div>
    );
  }

  return (
    <div className="auth-card">
      <div className="auth-card__head">
        <h1 className="auth-card__title">Yeni parol qur</h1>
        <p className="auth-card__lede">Köhnə parol bundan sonra işləməyəcək.</p>
      </div>
      {errors.form && <p className="auth-card__alert" role="alert">{errors.form}</p>}
      <form className="auth-form" onSubmit={submit} noValidate>
        <Field label="Yeni parol" type="password" name="new-password" autoComplete="new-password" value={password}
          onChange={(event) => setPassword(event.target.value)} hint={passwordHint(password)} error={errors.password} reveal autoFocus />
        <Field label="Parolu təkrar yaz" type="password" name="repeat-password" autoComplete="new-password" value={repeat}
          onChange={(event) => setRepeat(event.target.value)} error={errors.repeat} reveal />
        <button type="submit" className="button button--signal button--block" disabled={pending}>
          {pending ? "Yadda saxlanılır…" : "Parolu yenilə"}
        </button>
      </form>
    </div>
  );
}
