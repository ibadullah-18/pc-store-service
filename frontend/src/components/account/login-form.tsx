"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ACCOUNT_EVENT, AFTER_LOGIN_KEY, EMAIL_PATTERN, safeNext } from "@/lib/account";
import { ApiRequestError, apiFetch, describeError } from "@/lib/api/client";
import { Field } from "./field";
import { GoogleButton } from "./google-button";

/** Messages for the result of a Google round trip, passed back as ?google=. */
const googleResults: Record<string, string> = {
  conflict: "Bu e-poçtla artıq hesab var. E-poçt və parolla daxil ol, Google-u sonra hesabına bağlaya bilərsən.",
  failed: "Google ilə giriş tamamlanmadı. Yenidən cəhd et və ya e-poçt və parolla daxil ol.",
};

type Errors = { email?: string; password?: string; form?: string };

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const google = params.get("google");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>(() => (google && googleResults[google] ? { form: googleResults[google] } : {}));
  const [failures, setFailures] = useState(0);
  const [pending, setPending] = useState(false);
  const summary = useRef<HTMLParagraphElement>(null);

  // A finished Google sign-in lands here; continue to where the customer started.
  useEffect(() => {
    if (google !== "ok") return;
    const target = safeNext(sessionStorage.getItem(AFTER_LOGIN_KEY));
    sessionStorage.removeItem(AFTER_LOGIN_KEY);
    window.dispatchEvent(new Event(ACCOUNT_EVENT));
    router.replace(target);
  }, [google, router]);

  useEffect(() => {
    if (errors.form) summary.current?.focus();
  }, [errors.form]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const found: Errors = {};
    if (!email.trim()) found.email = "E-poçt ünvanını yaz.";
    else if (!EMAIL_PATTERN.test(email.trim())) found.email = "E-poçt ünvanı ad@nümunə.az formatında olmalıdır.";
    if (!password) found.password = "Parolu yaz.";
    setErrors(found);
    if (found.email || found.password) return;

    setPending(true);
    try {
      await apiFetch("/api/accounts/login", { method: "POST", body: JSON.stringify({ email: email.trim(), password }) });
      window.dispatchEvent(new Event(ACCOUNT_EVENT));
      router.replace(next);
      router.refresh();
    } catch (error) {
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      if (status === 401) {
        const count = failures + 1;
        setFailures(count);
        setErrors({
          form: count >= 3
            ? "Giriş yenə alınmadı. Bir neçə uğursuz cəhddən sonra hesab qısa müddətə bağlanır. Parolu bərpa etməyin daha sürətli olar."
            : "E-poçt və ya parol yanlışdır. Hesabı yeni açmısansa, əvvəlcə e-poçtuna gələn keçidlə ünvanını təsdiqlə.",
        });
      } else if (status === 400) {
        setErrors({ form: "E-poçt və ya parol qəbul olunmadı. Yazdıqlarını yoxla." });
      } else {
        setErrors({ form: describeError(error) });
      }
      setPending(false);
    }
  }

  const redirecting = google === "ok";

  return (
    <div className="auth-card">
      <div className="auth-card__head">
        <h1 className="auth-card__title">Hesabına daxil ol</h1>
        <p className="auth-card__lede">Sifarişlərini, təmir müraciətlərini və ünvanlarını bir yerdən izlə.</p>
      </div>

      {redirecting ? (
        <p className="auth-card__notice" role="status">Google ilə daxil oldun, yönləndirilirsən…</p>
      ) : (
        <>
          {errors.form && (
            <p ref={summary} className="auth-card__alert" role="alert" tabIndex={-1}>{errors.form}</p>
          )}

          <form className="auth-form" onSubmit={submit} noValidate>
            <Field
              label="E-poçt"
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              placeholder="ad@nümunə.az"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={errors.email}
              autoFocus
            />
            <Field
              label="Parol"
              type="password"
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={errors.password}
              reveal
              aside={<Link href="/parolu-unutdum" className="field__link">Parolu unutdum</Link>}
            />
            <button type="submit" className="button button--signal button--block" disabled={pending}>
              {pending ? "Daxil olunur…" : "Daxil ol"}
            </button>
          </form>

          <div className="auth-divider"><span>və ya</span></div>
          <GoogleButton next={next} />

          <p className="auth-card__switch">
            Hesabın yoxdur? <Link href={next === "/" ? "/qeydiyyat" : `/qeydiyyat?next=${encodeURIComponent(next)}`} className="text-link">Qeydiyyatdan keç</Link>
          </p>
        </>
      )}
    </div>
  );
}
