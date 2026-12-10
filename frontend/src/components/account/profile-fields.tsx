"use client";

import { normalizePhone } from "@/lib/account";
import { Field } from "./field";

export type ProfileValues = { firstName: string; lastName: string; gender: string; age: string; phoneNumber: string };
export type ProfileErrors = Partial<Record<keyof ProfileValues, string>>;

export const emptyProfile: ProfileValues = { firstName: "", lastName: "", gender: "", age: "", phoneNumber: "" };

/** Same rules as the backend's RegistrationProfile, so most mistakes never leave the browser. */
export function validateProfile(values: ProfileValues): ProfileErrors {
  const errors: ProfileErrors = {};
  if (!values.firstName.trim()) errors.firstName = "Adını yaz.";
  else if (values.firstName.trim().length > 100) errors.firstName = "Ad 100 simvoldan uzun ola bilməz.";
  if (!values.lastName.trim()) errors.lastName = "Soyadını yaz.";
  else if (values.lastName.trim().length > 100) errors.lastName = "Soyad 100 simvoldan uzun ola bilməz.";
  if (!values.gender) errors.gender = "Cinsini seç.";
  const age = Number(values.age);
  if (!values.age) errors.age = "Yaşını yaz.";
  else if (!Number.isInteger(age) || age < 1 || age > 120) errors.age = "Yaş 1 ilə 120 arasında olmalıdır.";
  if (!values.phoneNumber.trim()) errors.phoneNumber = "Mobil nömrəni yaz.";
  else if (!normalizePhone(values.phoneNumber)) errors.phoneNumber = "Nömrəni 050 123 45 67 və ya +994 50 123 45 67 formatında yaz.";
  return errors;
}

/** The profile as the API expects it. */
export function profilePayload(values: ProfileValues) {
  return {
    firstName: values.firstName.trim(),
    lastName: values.lastName.trim(),
    gender: values.gender,
    age: Number(values.age),
    phoneNumber: values.phoneNumber.trim(),
  };
}

/** Maps the API's ValidationProblem keys (FirstName, PhoneNumber…) onto the form. */
export function profileErrorsFrom(fieldErrors: Record<string, string[]> | null): ProfileErrors {
  const errors: ProfileErrors = {};
  for (const [key, messages] of Object.entries(fieldErrors ?? {})) {
    const name = (key.split(".").pop() ?? key).replace(/^./, (c) => c.toLowerCase()) as keyof ProfileValues;
    if (name in emptyProfile && messages[0]) errors[name] = messages[0];
  }
  return errors;
}

export function ProfileFields({ values, errors, onChange, autoFocus }: {
  values: ProfileValues;
  errors: ProfileErrors;
  onChange: (key: keyof ProfileValues, value: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <>
      <div className="auth-form__row">
        <Field label="Ad" name="given-name" autoComplete="given-name" value={values.firstName} onChange={(e) => onChange("firstName", e.target.value)} error={errors.firstName} autoFocus={autoFocus} />
        <Field label="Soyad" name="family-name" autoComplete="family-name" value={values.lastName} onChange={(e) => onChange("lastName", e.target.value)} error={errors.lastName} />
      </div>

      <fieldset className="choice" aria-describedby={errors.gender ? "gender-error" : undefined}>
        <legend className="field__label">Cins</legend>
        <div className="choice__options">
          {["Kişi", "Qadın"].map((option) => (
            <label key={option} className="choice__option">
              <input type="radio" name="gender" value={option} checked={values.gender === option} onChange={() => onChange("gender", option)} />
              <span>{option}</span>
            </label>
          ))}
        </div>
        {errors.gender && <p id="gender-error" className="field__error">{errors.gender}</p>}
      </fieldset>

      <div className="auth-form__row auth-form__row--narrow">
        <Field label="Yaş" name="age" inputMode="numeric" value={values.age} onChange={(e) => onChange("age", e.target.value.replace(/\D/g, "").slice(0, 3))} error={errors.age} />
        <Field
          label="Mobil nömrə"
          type="tel"
          name="tel"
          autoComplete="tel"
          placeholder="050 123 45 67"
          value={values.phoneNumber}
          onChange={(e) => onChange("phoneNumber", e.target.value)}
          hint="Yerli (050 123 45 67) və ya beynəlxalq (+994 50 123 45 67) formatda."
          error={errors.phoneNumber}
        />
      </div>
    </>
  );
}
