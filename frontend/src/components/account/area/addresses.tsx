"use client";

import { useState, type FormEvent } from "react";
import { metroStations, type SavedAddress } from "@/lib/account-data";
import { ApiRequestError, apiFetch, describeError } from "@/lib/api/client";
import { PencilIcon, PinIcon, PlusIcon, TrashIcon } from "../../icons";
import { Field, TextAreaField } from "../field";
import { ConfirmDelete } from "./confirm-delete";
import { ListSkeleton, LoadError, SectionHead, useResource } from "./shared";

type Draft = { label: string; address: string; metro: string; note: string };
type Errors = Partial<Record<keyof Draft, string>>;

const emptyDraft: Draft = { label: "", address: "", metro: "", note: "" };
const LIMIT = 20;

function validate(draft: Draft): Errors {
  const errors: Errors = {};
  if (!draft.label.trim()) errors.label = "Ünvana ad ver, məsələn “Ev” və ya “İş”.";
  else if (draft.label.trim().length > 60) errors.label = "Ad ən çox 60 simvol ola bilər.";
  if (!draft.address.trim()) errors.address = "Küçə, bina və mənzili yaz.";
  else if (draft.address.trim().length > 400) errors.address = "Ünvan ən çox 400 simvol ola bilər.";
  if (draft.metro.trim().length > 100) errors.metro = "Metro adı ən çox 100 simvol ola bilər.";
  if (draft.note.trim().length > 500) errors.note = "Qeyd ən çox 500 simvol ola bilər.";
  return errors;
}

export function AddressBook() {
  const [addresses, reload] = useResource<SavedAddress[]>("/api/accounts/addresses");
  // "new" opens the empty form; an id opens that address for editing.
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const list = addresses.kind === "ready" ? addresses.data : [];
  const full = list.length >= LIMIT;

  async function remove(id: string) {
    try {
      await apiFetch(`/api/accounts/addresses/${id}`, { method: "DELETE" });
      setNotice("Ünvan silindi.");
    } catch (error) {
      // A 404 means it was already gone; either way the list below is refreshed.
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
        title="Ünvanlar"
        lede="Sifariş verəndə saxladığın ünvanı bir toxunuşla seçirsən."
        action={addresses.kind === "ready" && editing !== "new" && (
          <button
            type="button"
            className="button button--navy"
            disabled={full}
            onClick={() => { setEditing("new"); setNotice(null); }}
          >
            <PlusIcon /> Ünvan əlavə et
          </button>
        )}
      />

      {notice && <p className="acct-note acct-note--done" role="status">{notice}</p>}
      {full && <p className="acct-note acct-note--wait">Ən çox {LIMIT} ünvan saxlamaq olar. Yenisini əlavə etmək üçün birini sil.</p>}

      {editing === "new" && (
        <AddressForm onCancel={() => setEditing(null)} onSaved={() => saved("Ünvan əlavə edildi.")} />
      )}

      {addresses.kind === "loading" && <ListSkeleton rows={2} height={110} />}
      {addresses.kind === "error" && <LoadError message={addresses.message} onRetry={reload} />}
      {addresses.kind === "ready" && list.length === 0 && editing !== "new" && (
        <div className="acct-card acct-empty">
          <p>Hələ ünvan saxlamamısan. Evin və ya iş yerin üçün ünvan əlavə et, kuryer üçün yaxın metronu və qeydi də yaz.</p>
        </div>
      )}

      {list.length > 0 && (
        <ul className="acct-grid">
          {list.map((entry) => (
            <li key={entry.id}>
              {editing === entry.id ? (
                <AddressForm
                  address={entry}
                  onCancel={() => setEditing(null)}
                  onSaved={() => saved("Ünvan yeniləndi.")}
                />
              ) : (
                <article className="acct-card acct-item">
                  <div className="acct-item__head">
                    <span className="acct-item__icon" aria-hidden="true"><PinIcon /></span>
                    <h2 className="acct-item__title">{entry.label}</h2>
                  </div>
                  <p className="acct-card__text">{entry.address}</p>
                  {entry.metro && <p className="acct-card__meta">Metro: {entry.metro}</p>}
                  {entry.note && <p className="acct-card__meta">Qeyd: {entry.note}</p>}
                  {deleting === entry.id ? (
                    <ConfirmDelete
                      question={`“${entry.label}” ünvanı silinsin?`}
                      onConfirm={() => remove(entry.id)}
                      onCancel={() => setDeleting(null)}
                    />
                  ) : (
                    <div className="acct-item__actions">
                      <button type="button" className="acct-action" onClick={() => { setEditing(entry.id); setNotice(null); }}>
                        <PencilIcon /> Redaktə et
                      </button>
                      <button type="button" className="acct-action acct-action--danger" onClick={() => setDeleting(entry.id)}>
                        <TrashIcon /> Sil
                      </button>
                    </div>
                  )}
                </article>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AddressForm({ address, onCancel, onSaved }: {
  address?: SavedAddress;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(address
    ? { label: address.label, address: address.address, metro: address.metro ?? "", note: address.note ?? "" }
    : emptyDraft);
  const [errors, setErrors] = useState<Errors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: keyof Draft) => (value: string) => {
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
    const body = JSON.stringify({
      label: draft.label.trim(),
      address: draft.address.trim(),
      metro: draft.metro.trim() || null,
      note: draft.note.trim() || null,
    });
    try {
      await apiFetch(address ? `/api/accounts/addresses/${address.id}` : "/api/accounts/addresses", {
        method: address ? "PUT" : "POST",
        body,
      });
      onSaved();
    } catch (error) {
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      setAlert(
        status === 409 ? `Ən çox ${LIMIT} ünvan saxlamaq olar. Yenisi üçün birini sil.`
          : status === 404 ? "Bu ünvan artıq silinib. Siyahını yenilə."
            : status === 400 ? "Ünvanı yoxla: bəzi sahələr çox uzundur və ya boşdur."
              : describeError(error),
      );
      setBusy(false);
    }
  }

  return (
    <form className="acct-card acct-form" onSubmit={submit} noValidate>
      <h2 className="acct-card__title">{address ? "Ünvanı redaktə et" : "Yeni ünvan"}</h2>
      {alert && <p className="acct-note acct-note--stop" role="alert">{alert}</p>}
      <div className="acct-form__row">
        <Field label="Ad" placeholder="Ev, İş…" value={draft.label} error={errors.label} maxLength={60}
          onChange={(event) => set("label")(event.target.value)} autoFocus />
        <Field label="Yaxın metro" hint="İstəyə bağlı" list="metro-stations" value={draft.metro} error={errors.metro}
          maxLength={100} onChange={(event) => set("metro")(event.target.value)} />
      </div>
      <TextAreaField label="Ünvan" placeholder="Küçə, bina, mənzil, mərtəbə" value={draft.address} error={errors.address}
        maxLength={400} autoComplete="street-address" onChange={(event) => set("address")(event.target.value)} />
      <TextAreaField label="Kuryer üçün qeyd" hint="İstəyə bağlı. Məsələn, giriş kodu və ya zəng vaxtı." rows={2}
        value={draft.note} error={errors.note} maxLength={500} onChange={(event) => set("note")(event.target.value)} />
      <datalist id="metro-stations">
        {metroStations.map((station) => <option key={station} value={station} />)}
      </datalist>
      <div className="acct-form__actions">
        <button type="submit" className="button button--signal" disabled={busy}>
          {busy ? "Saxlanılır…" : address ? "Dəyişikliyi saxla" : "Ünvanı saxla"}
        </button>
        <button type="button" className="button button--ghost acct-cancel" onClick={onCancel} disabled={busy}>Ləğv et</button>
      </div>
    </form>
  );
}
