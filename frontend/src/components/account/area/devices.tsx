"use client";

import { useState, type FormEvent } from "react";
import {
  deviceSpecs,
  deviceTitle,
  type CustomerDevice,
  type DeviceDetails,
  type DeviceType,
} from "@/lib/account-data";
import { ApiRequestError, apiFetch, describeError } from "@/lib/api/client";
import { DesktopIcon, LaptopIcon, PencilIcon, PlusIcon, TrashIcon } from "../../icons";
import { Field } from "../field";
import { ConfirmDelete } from "./confirm-delete";
import { ListSkeleton, LoadError, SectionHead, useResource } from "./shared";

type SpecKey = "cpu" | "ram" | "gpu" | "motherboard" | "storage";
type Draft = { type: DeviceType; brand: string; model: string } & Record<SpecKey, string>;
type Errors = Partial<Record<keyof Draft, string>>;

const specFields: { key: SpecKey; label: string; placeholder: string }[] = [
  { key: "cpu", label: "Prosessor", placeholder: "Ryzen 5 7600" },
  { key: "ram", label: "RAM", placeholder: "32 GB DDR5" },
  { key: "gpu", label: "Videokart", placeholder: "RTX 4070" },
  { key: "motherboard", label: "Ana plata", placeholder: "B650M" },
  { key: "storage", label: "Yaddaş", placeholder: "1 TB NVMe SSD" },
];

const emptyDraft: Draft = { type: "desktop", brand: "", model: "", cpu: "", ram: "", gpu: "", motherboard: "", storage: "" };

function toDraft(details: DeviceDetails): Draft {
  return {
    type: details.type, brand: details.brand ?? "", model: details.model,
    cpu: details.cpu ?? "", ram: details.ram ?? "", gpu: details.gpu ?? "",
    motherboard: details.motherboard ?? "", storage: details.storage ?? "",
  };
}

function validate(draft: Draft): Errors {
  const errors: Errors = {};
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
function payload(draft: Draft): DeviceDetails {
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

export function DeviceShelf() {
  const [devices, reload] = useResource<CustomerDevice[]>("/api/accounts/devices");
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const list = devices.kind === "ready" ? devices.data : [];

  async function remove(id: string) {
    try {
      await apiFetch(`/api/accounts/devices/${id}`, { method: "DELETE" });
      setNotice("Kompüter silindi.");
    } catch (error) {
      if (!(error instanceof ApiRequestError && error.detail.status === 404)) setNotice(describeError(error));
    }
    setDeleting(null);
    await reload();
  }

  async function saved(message: string) {
    setEditing(null);
    setNotice(message);
    await reload();
  }

  return (
    <div className="acct-sections">
      <SectionHead
        title="Kompüterlərim"
        lede="Servisə müraciət edəndə cihazı buradan seçirsən, usta nə ilə işləyəcəyini əvvəlcədən bilir."
        action={devices.kind === "ready" && editing !== "new" && (
          <button type="button" className="button button--navy" onClick={() => { setEditing("new"); setNotice(null); }}>
            <PlusIcon /> Kompüter əlavə et
          </button>
        )}
      />

      {notice && <p className="acct-note acct-note--done" role="status">{notice}</p>}

      {editing === "new" && <DeviceForm onCancel={() => setEditing(null)} onSaved={() => saved("Kompüter əlavə edildi.")} />}

      {devices.kind === "loading" && <ListSkeleton rows={2} height={150} />}
      {devices.kind === "error" && <LoadError message={devices.message} onRetry={reload} />}
      {devices.kind === "ready" && list.length === 0 && editing !== "new" && (
        <div className="acct-card acct-empty">
          <p>Hələ kompüter əlavə etməmisən. Noutbukun markasını və modelini, masaüstündə isə bildiyin hissələri yaz.</p>
        </div>
      )}

      {list.length > 0 && (
        <ul className="acct-grid">
          {list.map((device) => {
            const specs = deviceSpecs(device.details);
            const Icon = device.details.type === "laptop" ? LaptopIcon : DesktopIcon;
            return (
              <li key={device.id}>
                {editing === device.id ? (
                  <DeviceForm device={device} onCancel={() => setEditing(null)} onSaved={() => saved("Kompüter yeniləndi.")} />
                ) : (
                  <article className="acct-card acct-item acct-device">
                    <div className="acct-device__visual">
                      {device.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- admin-provided HTTPS model image on any host
                        <img src={device.imageUrl} alt="" loading="lazy" decoding="async" />
                      ) : (
                        <Icon />
                      )}
                    </div>
                    <div className="acct-device__body">
                      <span className="acct-device__type">{device.details.type === "laptop" ? "Noutbuk" : "Masaüstü"}</span>
                      <h2 className="acct-item__title">{deviceTitle(device.details)}</h2>
                      {specs.length > 0 && (
                        <dl className="acct-specs">
                          {specs.map(([label, value]) => (
                            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                          ))}
                        </dl>
                      )}
                    </div>
                    {deleting === device.id ? (
                      <ConfirmDelete
                        question={`“${deviceTitle(device.details)}” silinsin? Köhnə servis müraciətlərindəki məlumat qalır.`}
                        onConfirm={() => remove(device.id)}
                        onCancel={() => setDeleting(null)}
                      />
                    ) : (
                      <div className="acct-item__actions">
                        <button type="button" className="acct-action" onClick={() => { setEditing(device.id); setNotice(null); }}>
                          <PencilIcon /> Redaktə et
                        </button>
                        <button type="button" className="acct-action acct-action--danger" onClick={() => setDeleting(device.id)}>
                          <TrashIcon /> Sil
                        </button>
                      </div>
                    )}
                  </article>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function DeviceForm({ device, onCancel, onSaved }: {
  device?: CustomerDevice;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(device ? toDraft(device.details) : emptyDraft);
  const [errors, setErrors] = useState<Errors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const laptop = draft.type === "laptop";

  const set = (key: keyof Draft, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found = validate(draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    setAlert(null);
    try {
      await apiFetch(device ? `/api/accounts/devices/${device.id}` : "/api/accounts/devices", {
        method: device ? "PUT" : "POST",
        body: JSON.stringify(payload(draft)),
      });
      onSaved();
    } catch (error) {
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      setAlert(
        status === 404 ? "Bu kompüter artıq silinib. Siyahını yenilə."
          : status === 400 ? "Məlumatı yoxla: bəzi sahələr boşdur və ya çox uzundur."
            : describeError(error),
      );
      setBusy(false);
    }
  }

  return (
    <form className="acct-card acct-form" onSubmit={submit} noValidate>
      <h2 className="acct-card__title">{device ? "Kompüteri redaktə et" : "Yeni kompüter"}</h2>
      {alert && <p className="acct-note acct-note--stop" role="alert">{alert}</p>}

      <fieldset className="choice">
        <legend className="field__label">Növü</legend>
        <div className="choice__options">
          {([["desktop", "Masaüstü"], ["laptop", "Noutbuk"]] as const).map(([value, label]) => (
            <label key={value} className="choice__option">
              <input type="radio" name="device-type" value={value} checked={draft.type === value} onChange={() => set("type", value)} />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {laptop ? (
        <div className="acct-form__row">
          <Field label="Marka" placeholder="ASUS, Lenovo, HP…" value={draft.brand} error={errors.brand} maxLength={100}
            onChange={(event) => set("brand", event.target.value)} autoFocus={!device} />
          <Field label="Model" placeholder="ROG Strix G16" value={draft.model} error={errors.model} maxLength={120}
            onChange={(event) => set("model", event.target.value)} />
        </div>
      ) : (
        <>
          <Field label="Ad" hint="Özün tanıyacağın ad, məsələn “Oyun PC” və ya “Ofis kompüteri”." placeholder="Oyun PC"
            value={draft.model} error={errors.model} maxLength={120}
            onChange={(event) => set("model", event.target.value)} autoFocus={!device} />
          <p className="acct-form__hint">Bildiyin hissələri yaz, bilmədiklərini boş burax.</p>
          <div className="acct-form__row acct-form__row--specs">
            {specFields.map(({ key, label, placeholder }) => (
              <Field key={key} label={label} placeholder={placeholder} value={draft[key]} error={errors[key]} maxLength={120}
                onChange={(event) => set(key, event.target.value)} />
            ))}
          </div>
        </>
      )}

      <div className="acct-form__actions">
        <button type="submit" className="button button--signal" disabled={busy}>
          {busy ? "Saxlanılır…" : device ? "Dəyişikliyi saxla" : "Kompüteri saxla"}
        </button>
        <button type="button" className="button button--ghost acct-cancel" onClick={onCancel} disabled={busy}>Ləğv et</button>
      </div>
    </form>
  );
}
