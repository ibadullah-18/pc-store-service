"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ACCOUNT_EVENT, AFTER_LOGIN_KEY, normalizePhone, safeNext } from "@/lib/account";
import { ApiRequestError, apiFetch, describeError } from "@/lib/api/client";
import { Field } from "./field";

type Values = { firstName: string; lastName: string; gender: string; age: string; phoneNumber: string };
type Errors = Partial<Record<keyof Values, string>>;
type Outcome = { tone: "alert" | "done"; text: string; restart?: boolean } | null;

const empty: Values = { firstName: "", lastName: "", gender: "", age: "", phoneNumber: "" };

function validate(values: Values): Errors {
  const errors: Errors = {};
  if (!values.firstName.trim()) errors.firstName = "Adını yaz.";
  else if (values.firstName.trim().length > 100) errors.firstName = "Ad 100 simvoldan uzun ola bilməz.";
  if (!values.lastName.trim()) errors.lastName = "Soyadını yaz.";
  else if (values.lastName.trim().length > 100) errors.lastName = "Soyad 100 simvoldan uzun ola bilməz.";
  if (!values.gender) errors.gender = "Cinsini seç.";
  const age = Number(values.age);
  if (!values.age) errors.age = "Yaşını yaz.";
  else if (!Number.isInteger(age) || age < 1 || age > 120) errors.age = "Yaş 1 ilə 120 arasında tam ədəd olmalıdır.";
  if (!values.phoneNumber.trim()) errors.phoneNumber = "Mobil nömrəni yaz.";
  else if (!normalizePhone(values.phoneNumber)) errors.phoneNumber = "Nömrəni 050 123 45 67 və ya +994 50 123 45 67 formatında yaz.";
  return errors;
}

/** First Google sign-in: the backend needs the profile fields Google does not share. */
export function GoogleProfileForm() {
  const router = useRouter();
  const [values, setValues] = useState<Values>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [pending, setPending] = useState(false);
  const alertRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (outcome) alertRef.current?.focus();
  }, [outcome]);

  const set = (key: keyof Values) => (value: string) => setValues((current) => ({ ...current, [key]: value }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const found = validate(values);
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
        body: JSON.stringify({
          firstName: values.firstName.trim(),
          lastName: values.lastName.trim(),
          gender: values.gender,
          age: Number(values.age),
          phoneNumber: values.phoneNumber.trim(),
        }),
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
        <div className="auth-form__row">
          <Field label="Ad" name="given-name" autoComplete="given-name" value={values.firstName} onChange={(e) => set("firstName")(e.target.value)} error={errors.firstName} autoFocus />
          <Field label="Soyad" name="family-name" autoComplete="family-name" value={values.lastName} onChange={(e) => set("lastName")(e.target.value)} error={errors.lastName} />
        </div>

        <fieldset className="choice" aria-describedby={errors.gender ? "gender-error" : undefined}>
          <legend className="field__label">Cins</legend>
          <div className="choice__options">
            {["Kişi", "Qadın"].map((option) => (
              <label key={option} className="choice__option">
                <input type="radio" name="gender" value={option} checked={values.gender === option} onChange={() => set("gender")(option)} />
                <span>{option}</span>
              </label>
            ))}
          </div>
          {errors.gender && <p id="gender-error" className="field__error">{errors.gender}</p>}
        </fieldset>

        <div className="auth-form__row auth-form__row--narrow">
          <Field label="Yaş" name="age" inputMode="numeric" value={values.age} onChange={(e) => set("age")(e.target.value.replace(/\D/g, "").slice(0, 3))} error={errors.age} />
          <Field
            label="Mobil nömrə"
            type="tel"
            name="tel"
            autoComplete="tel"
            placeholder="050 123 45 67"
            value={values.phoneNumber}
            onChange={(e) => set("phoneNumber")(e.target.value)}
            hint="Yerli (050 123 45 67) və ya beynəlxalq (+994 50 123 45 67) formatda."
            error={errors.phoneNumber}
          />
        </div>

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
