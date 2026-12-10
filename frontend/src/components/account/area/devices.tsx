"use client";

import { useState, type FormEvent } from "react";
import { deviceSpecs, deviceTitle, type CustomerDevice } from "@/lib/account-data";
import { ApiRequestError, apiFetch, describeError } from "@/lib/api/client";
import { DesktopIcon, LaptopIcon, PencilIcon, PlusIcon, TrashIcon } from "../../icons";
import { ConfirmDelete } from "./confirm-delete";
import { DeviceFields, devicePayload, emptyDeviceDraft, toDeviceDraft, validateDevice, type DeviceDraft, type DeviceErrors } from "./device-fields";
import { ListSkeleton, LoadError, SectionHead, useResource } from "./shared";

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
  const [draft, setDraft] = useState<DeviceDraft>(device ? toDeviceDraft(device.details) : emptyDeviceDraft);
  const [errors, setErrors] = useState<DeviceErrors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof DeviceDraft, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found = validateDevice(draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    setAlert(null);
    try {
      await apiFetch(device ? `/api/accounts/devices/${device.id}` : "/api/accounts/devices", {
        method: device ? "PUT" : "POST",
        body: JSON.stringify(devicePayload(draft)),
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

      <DeviceFields draft={draft} errors={errors} onChange={set} autoFocus={!device} />

      <div className="acct-form__actions">
        <button type="submit" className="button button--signal" disabled={busy}>
          {busy ? "Saxlanılır…" : device ? "Dəyişikliyi saxla" : "Kompüteri saxla"}
        </button>
        <button type="button" className="button button--ghost acct-cancel" onClick={onCancel} disabled={busy}>Ləğv et</button>
      </div>
    </form>
  );
}
