"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { SLUG_PATTERN, slugify } from "@/lib/admin-catalog";
import { adminFetch } from "@/lib/admin";
import type { Brand } from "@/lib/api/types";
import { describeError } from "@/lib/api/client";
import { Field } from "../account/field";
import { ListSkeleton, LoadError, SectionHead, StatusPill } from "../account/area/shared";

type Load = { kind: "loading" } | { kind: "ready"; data: Brand[] } | { kind: "error"; message: string };
type Notice = { tone: "done" | "stop"; text: string } | null;

/** Brands are never deleted: a disabled brand leaves the shop filters but keeps its products' history. */
export function AdminBrands() {
  const [state, setState] = useState<Load>({ kind: "loading" });
  const [notice, setNotice] = useState<Notice>(null);
  const [editing, setEditing] = useState<{ slug: string; name: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setState({ kind: "ready", data: await adminFetch<Brand[]>("/api/admin/catalog/brands") });
    } catch (error) {
      setState({ kind: "error", message: describeError(error) });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function save(brand: Brand, text: string) {
    setBusy(brand.slug);
    setNotice(null);
    try {
      await adminFetch(`/api/admin/catalog/brands/${brand.slug}`, { method: "PUT", body: JSON.stringify({ name: brand.name, enabled: brand.enabled }) });
      setEditing(null);
      setNotice({ tone: "done", text });
      await load();
    } catch (error) {
      setNotice({ tone: "stop", text: describeError(error) });
    } finally {
      setBusy(null);
    }
  }

  const brands = state.kind === "ready" ? state.data : [];

  return (
    <div className="acct-sections">
      <SectionHead title="Markalar" level={1} lede="Deaktiv marka saytın filtrlərindən çıxır, amma silinmir. Məhsula yalnız aktiv marka seçmək olar." />
      {notice && <p className={`acct-note acct-note--${notice.tone}`} role="status">{notice.text}</p>}

      <NewBrand existing={brands} onCreate={(brand) => save(brand, `“${brand.name}” markası əlavə olundu.`)} busy={busy === "new"} />

      {state.kind === "loading" && <ListSkeleton rows={4} height={52} />}
      {state.kind === "error" && <LoadError message={state.message} onRetry={load} />}
      {state.kind === "ready" && (brands.length === 0 ? (
        <div className="acct-card acct-empty"><p>Hələ marka yoxdur. Yuxarıdakı formdan ilkini əlavə et.</p></div>
      ) : (
        <div className="acct-card admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th scope="col">Ad</th><th scope="col">Slug</th><th scope="col">Vəziyyət</th><th scope="col"><span className="visually-hidden">Əməliyyatlar</span></th></tr></thead>
            <tbody>
              {brands.map((brand) => (
                <tr key={brand.slug}>
                  <th scope="row">
                    {editing?.slug === brand.slug ? (
                      <input className="admin-input" aria-label={`${brand.name} markasının yeni adı`} value={editing.name} maxLength={100} autoFocus
                        onChange={(event) => setEditing({ slug: brand.slug, name: event.target.value })}
                        onKeyDown={(event) => { if (event.key === "Escape") setEditing(null); }} />
                    ) : brand.name}
                  </th>
                  <td><code>{brand.slug}</code></td>
                  <td><StatusPill tone={brand.enabled ? "done" : "stop"}>{brand.enabled ? "Aktiv" : "Deaktiv"}</StatusPill></td>
                  <td className="admin-table__actions">
                    {editing?.slug === brand.slug ? (
                      <>
                        <button type="button" className="button button--navy admin-small" disabled={busy !== null || !editing.name.trim()}
                          onClick={() => save({ ...brand, name: editing.name.trim() }, "Markanın adı dəyişdi.")}>Saxla</button>
                        <button type="button" className="button button--ghost acct-cancel admin-small" onClick={() => setEditing(null)}>İmtina</button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="button button--ghost acct-cancel admin-small" disabled={busy !== null}
                          onClick={() => setEditing({ slug: brand.slug, name: brand.name })}>Adını dəyiş</button>
                        <button type="button" className="button button--ghost acct-cancel admin-small" disabled={busy !== null}
                          onClick={() => save({ ...brand, enabled: !brand.enabled }, brand.enabled ? `“${brand.name}” deaktiv edildi.` : `“${brand.name}” aktiv edildi.`)}>
                          {brand.enabled ? "Deaktiv et" : "Aktiv et"}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

function NewBrand({ existing, onCreate, busy }: { existing: Brand[]; onCreate: (brand: Brand) => Promise<void>; busy: boolean }) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; slug?: string }>({});
  const effectiveSlug = slugTouched ? slug : slugify(name);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: typeof errors = {};
    if (!name.trim()) found.name = "Markanın adını yaz.";
    if (!SLUG_PATTERN.test(effectiveSlug) || effectiveSlug.length > 60) found.slug = "Kiçik latın hərfləri, rəqəmlər və tək tire; 60 simvola qədər.";
    // Saving an existing slug would silently rename that brand, so it is refused here.
    else if (existing.some((brand) => brand.slug === effectiveSlug)) found.slug = "Bu slug artıq var. Mövcud markanı cədvəldə dəyiş.";
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    await onCreate({ slug: effectiveSlug, name: name.trim(), enabled: true });
    setName(""); setSlug(""); setSlugTouched(false);
  }

  return (
    <form className="acct-card admin-form admin-inline-form" onSubmit={submit} noValidate aria-labelledby="new-brand">
      <h2 id="new-brand" className="acct-card__title">Yeni marka</h2>
      <div className="admin-inline-form__fields">
        <Field label="Ad" placeholder="ASUS" value={name} error={errors.name} maxLength={100} onChange={(event) => setName(event.target.value)} />
        <Field label="Slug" hint="Ünvanda və filtrdə istifadə olunur, sonra dəyişmir." value={effectiveSlug} error={errors.slug} maxLength={60}
          onChange={(event) => { setSlug(event.target.value); setSlugTouched(true); }} />
        <button type="submit" className="button button--navy" disabled={busy}>Əlavə et</button>
      </div>
    </form>
  );
}
