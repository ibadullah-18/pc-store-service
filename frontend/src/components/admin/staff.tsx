"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ADMIN_ACCESS_EVENT, adminFetch, type Permission } from "@/lib/admin";
import { ApiRequestError, describeError } from "@/lib/api/client";
import { Field } from "../account/field";
import { ListSkeleton, LoadError, SectionHead } from "../account/area/shared";

type StaffMember = { id: string; email: string; firstName: string | null; lastName: string | null; permissions: Permission[] };
type StaffList = { availablePermissions: Permission[]; items: StaffMember[] };
type Load = { kind: "loading" } | { kind: "ready"; data: StaffList } | { kind: "error"; message: string };
type Notice = { tone: "done" | "stop"; text: string } | null;

const labels: Record<Permission, [string, string]> = {
  dashboard: ["Panel", "Günün satışları, nağd kassa və statistika."],
  orders: ["Sifarişlər", "Sifarişləri görmək və statusunu dəyişmək."],
  "cash-payments": ["Nağd ödəniş", "Təhvil zamanı alınan nağd pulu qeyd etmək."],
  repairs: ["Servis", "Təmir sorğuları və müştəri ilə əlaqə."],
  catalog: ["Kataloq", "Məhsullar, markalar, filtrlər və PC yığımı."],
  marketing: ["Marketinq", "Kampaniyalar, promo kodlar və bannerlər."],
  "site-content": ["Sayt məzmunu", "Sayt ayarları, footer və mətn səhifələri."],
};

const label = (permission: Permission) => labels[permission]?.[0] ?? permission;

/** Administrator-only. Accounts must already exist and have a confirmed e-mail before they can be granted access. */
export function AdminStaff() {
  const [state, setState] = useState<Load>({ kind: "loading" });
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [granted, setGranted] = useState<Permission[]>([]);
  const [errors, setErrors] = useState<{ email?: string; permissions?: string }>({});
  const [editing, setEditing] = useState<{ id: string; permissions: Permission[] } | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setState({ kind: "ready", data: await adminFetch<StaffList>("/api/admin/staff") });
    } catch (error) {
      setState({ kind: "error", message: describeError(error) });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const data = state.kind === "ready" ? state.data : null;

  async function put(target: string, permissions: Permission[]) {
    await adminFetch("/api/admin/staff", { method: "PUT", body: JSON.stringify({ email: target, permissions }) });
    // Lets the shell re-read access in case the administrator edited a role they also watch in another tab.
    window.dispatchEvent(new Event(ADMIN_ACCESS_EVENT));
  }

  async function grant(event: FormEvent) {
    event.preventDefault();
    const target = email.trim();
    const found: typeof errors = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) found.email = "E-poçt ünvanını yoxla.";
    else if (data?.items.some((item) => item.email.toLowerCase() === target.toLowerCase())) found.email = "Bu işçi artıq siyahıdadır; icazələrini aşağıda dəyiş.";
    if (granted.length === 0) found.permissions = "Ən azı bir bölmə seç.";
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setNotice(null);
    try {
      await put(target, granted);
      setEmail("");
      setGranted([]);
      setNotice({ tone: "done", text: `${target} hesabına icazə verildi. Dəyişiklik dərhal qüvvəyə minir.` });
      await load();
    } catch (error) {
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      if (status === 404) setErrors({ email: "Bu e-poçtla təsdiqlənmiş hesab yoxdur. İşçi əvvəlcə saytda qeydiyyatdan keçib e-poçtunu təsdiqləməlidir." });
      else if (status === 409) setErrors({ email: "Bu hesab administratordur və onsuz da bütün bölmələrə girə bilir." });
      else setNotice({ tone: "stop", text: describeError(error) });
    } finally {
      setBusy(false);
    }
  }

  async function update(member: StaffMember, permissions: Permission[]) {
    if (permissions.length === 0) {
      setNotice({ tone: "stop", text: "Ən azı bir bölmə seçili qalmalıdır. Bütün icazəni götürmək üçün “Girişi ləğv et” düyməsini istifadə et." });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await put(member.email, permissions);
      setEditing(null);
      setNotice({ tone: "done", text: `${member.email} üçün icazələr yeniləndi.` });
      await load();
    } catch (error) {
      setNotice({ tone: "stop", text: describeError(error) });
    } finally {
      setBusy(false);
    }
  }

  async function revoke(member: StaffMember) {
    setBusy(true);
    setNotice(null);
    try {
      await adminFetch(`/api/admin/staff/${encodeURIComponent(member.id)}`, { method: "DELETE" });
      setNotice({ tone: "done", text: `${member.email} artıq admin panelinə girə bilməz.` });
    } catch (error) {
      setNotice({ tone: "stop", text: error instanceof ApiRequestError && error.detail.status === 404 ? "Bu işçinin girişi artıq ləğv olunub." : describeError(error) });
    } finally {
      setConfirmRevoke(null);
      setBusy(false);
      await load();
    }
  }

  return (
    <div className="acct-sections">
      <SectionHead title="İşçilər" level={1} lede="Hər işçi yalnız ona verilən bölmələri görür. Sən administrator kimi hamısına girə bilirsən." />
      {notice && <p className={`acct-note acct-note--${notice.tone}`} role="status">{notice.text}</p>}

      {state.kind === "loading" && <ListSkeleton rows={3} height={96} />}
      {state.kind === "error" && <LoadError message={state.message} onRetry={load} />}
      {data && (
        <>
          <form className="acct-card admin-form" onSubmit={grant} noValidate aria-labelledby="grant-title">
            <h2 id="grant-title" className="acct-card__title">İşçi əlavə et</h2>
            <Field label="E-poçt" type="email" hint="İşçinin saytda qeydiyyatdan keçdiyi və təsdiqlədiyi ünvan." value={email}
              error={errors.email} maxLength={254} onChange={(event) => setEmail(event.target.value)} />
            <PermissionPicker available={data.availablePermissions} value={granted} onChange={setGranted} legend="Bölmələr" />
            {errors.permissions && <p className="field__error" role="alert">{errors.permissions}</p>}
            <div className="admin-form__actions">
              <button type="submit" className="button button--navy" disabled={busy}>{busy ? "Saxlanılır…" : "İcazə ver"}</button>
            </div>
          </form>

          {data.items.length === 0 ? (
            <div className="acct-card acct-empty"><p>Hələ işçi yoxdur. Yuxarıdakı formla ilk işçiyə icazə ver.</p></div>
          ) : (
            <ul className="admin-staff">
              {data.items.map((member) => {
                const name = [member.firstName, member.lastName].filter(Boolean).join(" ");
                const isEditing = editing?.id === member.id;
                return (
                  <li key={member.id} className="acct-card admin-staff__item">
                    <div className="admin-card__head">
                      <div>
                        <h2 className="acct-card__title">{name || member.email}</h2>
                        {name && <p className="acct-card__meta">{member.email}</p>}
                      </div>
                      {!isEditing && (
                        <div className="admin-staff__actions">
                          <button type="button" className="button button--ghost acct-cancel admin-small" disabled={busy}
                            onClick={() => { setEditing({ id: member.id, permissions: member.permissions }); setConfirmRevoke(null); }}>İcazələri dəyiş</button>
                          {confirmRevoke === member.id ? (
                            <>
                              <button type="button" className="button admin-danger admin-small" disabled={busy} onClick={() => revoke(member)}>Bəli, ləğv et</button>
                              <button type="button" className="button button--ghost acct-cancel admin-small" autoFocus onClick={() => setConfirmRevoke(null)}>İmtina</button>
                            </>
                          ) : (
                            <button type="button" className="button button--ghost acct-cancel admin-small" disabled={busy}
                              onClick={() => setConfirmRevoke(member.id)}>Girişi ləğv et</button>
                          )}
                        </div>
                      )}
                    </div>
                    {isEditing ? (
                      <div className="admin-form">
                        <PermissionPicker available={data.availablePermissions} value={editing.permissions}
                          onChange={(permissions) => setEditing({ id: member.id, permissions })} legend={`${member.email} üçün bölmələr`} />
                        <div className="admin-form__actions">
                          <button type="button" className="button button--navy" disabled={busy} onClick={() => update(member, editing.permissions)}>Saxla</button>
                          <button type="button" className="button button--ghost acct-cancel" onClick={() => setEditing(null)}>İmtina</button>
                        </div>
                      </div>
                    ) : (
                      <ul className="admin-chips" aria-label="İcazələr">
                        {member.permissions.map((permission) => <li key={permission} className="admin-tag">{label(permission)}</li>)}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function PermissionPicker({ available, value, onChange, legend }: {
  available: Permission[]; value: Permission[]; onChange: (value: Permission[]) => void; legend: string;
}) {
  return (
    <fieldset className="admin-group">
      <legend className="admin-group__title">{legend}</legend>
      <div className="admin-permissions">
        {available.map((permission) => (
          <label key={permission} className="admin-check">
            <input type="checkbox" checked={value.includes(permission)}
              onChange={(event) => onChange(event.target.checked ? [...value, permission] : value.filter((item) => item !== permission))} />
            <span><strong>{label(permission)}</strong><span>{labels[permission]?.[1]}</span></span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
