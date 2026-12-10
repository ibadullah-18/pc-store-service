"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { EMAIL_PATTERN, passwordError, passwordHint, safeNext } from "@/lib/account";
import { ApiRequestError, apiFetch, describeError } from "@/lib/api/client";
import { Field } from "./field";
import { ProfileFields, emptyProfile, profileErrorsFrom, profilePayload, validateProfile, type ProfileErrors, type ProfileValues } from "./profile-fields";
import { ResendConfirmation } from "./resend-confirmation";

type Errors = ProfileErrors & { email?: string; password?: string; form?: string };

export function RegisterForm() {
  const next = safeNext(useSearchParams().get("next"));
  const loginHref = next === "/" ? "/giris" : `/giris?next=${encodeURIComponent(next)}`;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [profile, setProfile] = useState<ProfileValues>(emptyProfile);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (errors.form) alertRef.current?.focus();
  }, [errors.form]);
  useEffect(() => {
    if (sentTo) doneRef.current?.focus();
  }, [sentTo]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const found: Errors = validateProfile(profile);
    if (!email.trim()) found.email = "E-poçt ünvanını yaz.";
    else if (!EMAIL_PATTERN.test(email.trim()) || email.trim().length > 254) found.email = "E-poçt ünvanı ad@nümunə.az formatında olmalıdır.";
    const badPassword = passwordError(password);
    if (badPassword) found.password = badPassword;
    setErrors(found);
    if (Object.keys(found).length) return;

    setPending(true);
    try {
      await apiFetch("/api/accounts/register", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password, profile: profilePayload(profile) }),
      });
      setSentTo(email.trim());
    } catch (error) {
      if (error instanceof ApiRequestError && error.detail.status === 400) {
        const fromApi: Errors = profileErrorsFrom(error.detail.fieldErrors);
        const keys = Object.keys(error.detail.fieldErrors ?? {}).map((key) => key.toLowerCase());
        if (keys.some((key) => key.endsWith("email"))) fromApi.email = "Bu e-poçt ünvanı qəbul olunmadı.";
        if (keys.some((key) => key.endsWith("password") || key === "account")) fromApi.password = "Bu parol qəbul olunmadı. Başqa, daha uzun parol seç.";
        setErrors({ ...fromApi, form: "Hesab yaradılmadı. Qırmızı ilə göstərilən sahələri düzəlt." });
      } else {
        setErrors({ form: describeError(error) });
      }
    }
    setPending(false);
  }

  if (sentTo) {
    return (
      <div className="auth-card">
        <div className="auth-card__head">
          <h1 ref={doneRef} className="auth-card__title" tabIndex={-1}>E-poçtunu təsdiqlə</h1>
          <p className="auth-card__lede">
            <strong className="auth-card__email">{sentTo}</strong> ünvanına təsdiq keçidi göndərdik. Keçidə daxil ol, sonra hesabına gir.
            Bu e-poçtla artıq hesabın varsa, yeni hesab açılmır: sadəcə daxil ol.
          </p>
        </div>
        <Link href={loginHref} className="button button--signal button--block">Girişə keç</Link>
        <div className="auth-divider"><span>məktub gəlmədi?</span></div>
        <ResendConfirmation email={sentTo} />
      </div>
    );
  }

  return (
    <div className="auth-card">
      <div className="auth-card__head">
        <h1 className="auth-card__title">Hesab yarat</h1>
        <p className="auth-card__lede">Sifariş vermək, təmirə müraciət etmək və statusu izləmək üçün.</p>
      </div>

      {errors.form && <p ref={alertRef} className="auth-card__alert" role="alert" tabIndex={-1}>{errors.form}</p>}

      <form className="auth-form" onSubmit={submit} noValidate>
        <ProfileFields values={profile} errors={errors} onChange={(key, value) => setProfile((current) => ({ ...current, [key]: value }))} autoFocus />
        <Field
          label="E-poçt"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder="ad@nümunə.az"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          hint="Təsdiq keçidi bu ünvana gələcək."
          error={errors.email}
        />
        <Field
          label="Parol"
          type="password"
          name="new-password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          hint={passwordHint(password)}
          error={errors.password}
          reveal
        />
        <button type="submit" className="button button--signal button--block" disabled={pending}>
          {pending ? "Hesab yaradılır…" : "Hesab yarat"}
        </button>
      </form>

      <p className="auth-card__switch">Artıq hesabın var? <Link href={loginHref} className="text-link">Daxil ol</Link></p>
    </div>
  );
}
