"use client";

import type { DeviceDetails, DeviceType } from "@/lib/account-data";
import { Field } from "../field";

type SpecKey = "cpu" | "ram" | "gpu" | "motherboard" | "storage";
export type DeviceDraft = { type: DeviceType; brand: string; model: string } & Record<SpecKey, string>;
export type DeviceErrors = Partial<Record<keyof DeviceDraft, string>>;

const specFields: { key: SpecKey; label: string; placeholder: string }[] = [
  { key: "cpu", label: "Prosessor", placeholder: "Ryzen 5 7600" },
  { key: "ram", label: "RAM", placeholder: "32 GB DDR5" },
  { key: "gpu", label: "Videokart", placeholder: "RTX 4070" },
  { key: "motherboard", label: "Ana plata", placeholder: "B650M" },
  { key: "storage", label: "Yaddaş", placeholder: "1 TB NVMe SSD" },
];

export const emptyDeviceDraft: DeviceDraft = { type: "desktop", brand: "", model: "", cpu: "", ram: "", gpu: "", motherboard: "", storage: "" };

export function toDeviceDraft(details: DeviceDetails): DeviceDraft {
  return {
    type: details.type, brand: details.brand ?? "", model: details.model,
    cpu: details.cpu ?? "", ram: details.ram ?? "", gpu: details.gpu ?? "",
    motherboard: details.motherboard ?? "", storage: details.storage ?? "",
  };
}

export function validateDevice(draft: DeviceDraft): DeviceErrors {
  const errors: DeviceErrors = {};
  const model = draft.model.trim();
  if (!model) errors.model = draft.type === "laptop" ? "Modeli yaz, məsələn “ROG Strix G16”." : "Kompüterə ad ver, məsələn “Oyun PC”.";
  else if (model.length > 120) errors.model = "Ən çox 120 simvol ola bilər.";
  if (draft.type === "laptop" && !draft.brand.trim()) errors.brand = "Markanı yaz, məsələn “ASUS”.";
  else if (draft.brand.trim().length > 100) errors.brand = "Ən çox 100 simvol ola bilər.";
  for (const { key } of specFields) {
    if (draft[key].trim().length > 120) errors[key] = "Ən çox 120 simvol ola bilər.";
  }
  return errors;
}

/** Laptops are described by brand and model; desktops by a name and the parts the customer knows. */
export function devicePayload(draft: DeviceDraft): DeviceDetails {
  const optional = (value: string) => value.trim() || null;
  const laptop = draft.type === "laptop";
  return {
    type: draft.type,
    model: draft.model.trim(),
    brand: laptop ? optional(draft.brand) : null,
    cpu: laptop ? null : optional(draft.cpu),
    ram: laptop ? null : optional(draft.ram),
    gpu: laptop ? null : optional(draft.gpu),
    motherboard: laptop ? null : optional(draft.motherboard),
    storage: laptop ? null : optional(draft.storage),
  };
}

/** Type switch plus the fields for that type, shared by Kompüterlərim and the repair request form. */
export function DeviceFields({ draft, errors, onChange, autoFocus, name = "device-type" }: {
  draft: DeviceDraft;
  errors: DeviceErrors;
  onChange: (key: keyof DeviceDraft, value: string) => void;
  autoFocus?: boolean;
  name?: string;
}) {
  const laptop = draft.type === "laptop";
  return (
    <>
      <fieldset className="choice">
        <legend className="field__label">Növü</legend>
        <div className="choice__options">
          {([["desktop", "Masaüstü"], ["laptop", "Noutbuk"]] as const).map(([value, label]) => (
            <label key={value} className="choice__option">
              <input type="radio" name={name} value={value} checked={draft.type === value} onChange={() => onChange("type", value)} />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {laptop ? (
        <div className="acct-form__row">
          <Field label="Marka" placeholder="ASUS, Lenovo, HP…" value={draft.brand} error={errors.brand} maxLength={100}
            onChange={(event) => onChange("brand", event.target.value)} autoFocus={autoFocus} />
          <Field label="Model" placeholder="ROG Strix G16" value={draft.model} error={errors.model} maxLength={120}
            onChange={(event) => onChange("model", event.target.value)} />
        </div>
      ) : (
        <>
          <Field label="Ad" hint="Özün tanıyacağın ad, məsələn “Oyun PC” və ya “Ofis kompüteri”." placeholder="Oyun PC"
            value={draft.model} error={errors.model} maxLength={120}
            onChange={(event) => onChange("model", event.target.value)} autoFocus={autoFocus} />
          <p className="acct-form__hint">Bildiyin hissələri yaz, bilmədiklərini boş burax.</p>
          <div className="acct-form__row acct-form__row--specs">
            {specFields.map(({ key, label, placeholder }) => (
              <Field key={key} label={label} placeholder={placeholder} value={draft[key]} error={errors[key]} maxLength={120}
                onChange={(event) => onChange(key, event.target.value)} />
            ))}
          </div>
        </>
      )}
    </>
  );
}
