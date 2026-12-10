"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ACCOUNT_EVENT, AFTER_LOGIN_KEY, safeNext } from "@/lib/account";
import { ApiRequestError, apiFetch, describeError } from "@/lib/api/client";
import { ProfileFields, emptyProfile, profilePayload, validateProfile, type ProfileErrors, type ProfileValues } from "./profile-fields";

type Outcome = { tone: "alert" | "done"; text: string; restart?: boolean } | null;

/** First Google sign-in: the backend needs the profile fields Google does not share. */
export function GoogleProfileForm() {
  const router = useRouter();
  const [values, setValues] = useState<ProfileValues>(emptyProfile);
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [pending, setPending] = useState(false);
  const alertRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (outcome) alertRef.current?.focus();
  }, [outcome]);


  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const found = validateProfile(values);
    setErrors(found);
    if (Object.keys(found).length) return;

    setPending(true);
    setOutcome(null);
    try {
      const response = await fetch("/api/accounts/google/complete", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json", "X-KomputerServis-Request": "1" },
        body: JSON.stringify(profilePayload(values)),
      });
      if (response.status === 204) {
        const target = safeNext(sessionStorage.getItem(AFTER_LOGIN_KEY));
        sessionStorage.removeItem(AFTER_LOGIN_KEY);
        window.dispatchEvent(new Event(ACCOUNT_EVENT));
        router.replace(target);
        router.refresh();
        return;
      }
      if (response.status === 202) {
        setOutcome({ tone: "done", text: "Hesab yaradıldı. E-poçtuna təsdiq keçidi göndərdik. Keçidə daxil olandan sonra Google ilə yenidən gir." });
      } else if (response.status === 409) {
        setOutcome({ tone: "alert", text: "Bu e-poçtla artıq hesab var. E-poçt və parolla daxil ol." });
      } else if (response.status === 401) {
        setOutcome({ tone: "alert", text: "Google təsdiqinin vaxtı bitib (5 dəqiqə). Google ilə girişi yenidən başlat.", restart: true });
      } else {
        throw new ApiRequestError({ status: response.status, requestId: response.headers.get("X-Request-ID"), fieldErrors: null, code: null });
      }
    } catch (error) {
      setOutcome({ tone: "alert", text: response400(error) });
    }
    setPending(false);
  }

  if (outcome?.tone === "done") {
    return (
      <div className="auth-card">
        <h1 className="auth-card__title">E-poçtunu təsdiqlə</h1>
        <p ref={alertRef} className="auth-card__notice" role="status" tabIndex={-1}>{outcome.text}</p>
        <Link href="/giris" className="button button--signal button--block">Girişə qayıt</Link>
      </div>
    );
  }

  return (
    <div className="auth-card">
      <div className="auth-card__head">
        <h1 className="auth-card__title">Profilini tamamla</h1>
        <p className="auth-card__lede">Google hesabın təsdiqləndi. Sifariş və təmir üçün bir neçə məlumat lazımdır.</p>
      </div>

      {outcome && (
        <p ref={alertRef} className="auth-card__alert" role="alert" tabIndex={-1}>
          {outcome.text} {outcome.restart && <Link href="/giris" className="text-link">Girişə qayıt</Link>}
        </p>
      )}

      <form className="auth-form" onSubmit={submit} noValidate>
        <ProfileFields values={values} errors={errors} onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))} autoFocus />

        <button type="submit" className="button button--signal button--block" disabled={pending}>
          {pending ? "Hesab yaradılır…" : "Hesabı yarat"}
        </button>
      </form>
    </div>
  );
}

function response400(error: unknown) {
  if (error instanceof ApiRequestError && error.detail.status === 400) return "Məlumatlar qəbul olunmadı. Sahələri yoxlayıb yenidən göndər.";
  return describeError(error);
}
