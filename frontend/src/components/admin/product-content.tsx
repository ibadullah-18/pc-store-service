"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { isHttpsUrl, type AdminProduct } from "@/lib/admin-catalog";
import { adminFetch } from "@/lib/admin";
import type { Brand, CatalogFilter, ProductDetail, ProductMedia } from "@/lib/api/types";
import { ApiRequestError, describeError } from "@/lib/api/client";
import { ArrowUpIcon, PlusIcon, TrashIcon } from "../icons";

type Notice = { tone: "done" | "stop"; text: string } | null;
type Lists = { brands: Brand[]; filters: CatalogFilter[] } | null;

const MAX_DETAILS = 100;
const MAX_MEDIA = 30;

/**
 * Brand, free detail rows, gallery URLs and filter values. Saved through the
 * content endpoint with the product version; the draft survives a conflict so
 * the editor can save again on top of the latest version.
 */
export function ProductContent({ product, onSaved }: { product: AdminProduct; onSaved: () => Promise<unknown> }) {
  const [lists, setLists] = useState<Lists>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [brand, setBrand] = useState(product.brand ?? "");
  const [details, setDetails] = useState<ProductDetail[]>(product.details ?? []);
  const [media, setMedia] = useState<ProductMedia[]>(product.media ?? []);
  const [filters, setFilters] = useState<Record<string, string>>(
    Object.fromEntries((product.filters ?? []).map((item) => [item.key, item.value])));
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      adminFetch<Brand[]>("/api/admin/catalog/brands"),
      adminFetch<CatalogFilter[]>("/api/admin/catalog/filters"),
    ]).then(([brands, filterList]) => { if (!cancelled) setLists({ brands, filters: filterList }); })
      .catch((error) => { if (!cancelled) setListError(describeError(error)); });
    return () => { cancelled = true; };
  }, []);

  const brandList = lists?.brands ?? [];
  const chosenBrand = brandList.find((item) => item.slug === brand);
  const activeFilters = (lists?.filters ?? []).filter((item) => item.enabled);
  // Filter values are stored upper-cased; match them back to the admin's spelling for the select.
  const valueFor = (filter: CatalogFilter) => {
    const stored = filters[filter.key];
    return stored ? filter.values.find((value) => value.toUpperCase() === stored.toUpperCase()) ?? "" : "";
  };

  function problems(): string | null {
    if (brand && chosenBrand && !chosenBrand.enabled) return `“${chosenBrand.name}” markası deaktivdir. Başqa marka seç və ya markanı aktiv et.`;
    if (details.some((row) => !row.label.trim() || !row.value.trim())) return "Hər detal sətrində həm ad, həm dəyər olmalıdır. Boş sətri sil.";
    if (media.some((item) => !isHttpsUrl(item.url))) return "Hər şəkil və video ünvanı https:// ilə başlayan tam URL olmalıdır.";
    return null;
  }

  async function save() {
    const problem = problems();
    if (problem) { setNotice({ tone: "stop", text: problem }); return; }
    setBusy(true);
    setNotice(null);
    const chosen = activeFilters.flatMap((filter) => (valueFor(filter) ? [{ key: filter.key, value: valueFor(filter) }] : []));
    try {
      await adminFetch(`/api/admin/catalog/products/${product.id}/content`, {
        method: "PUT",
        body: JSON.stringify({
          brand: brand || null,
          details: details.map((row) => ({ label: row.label.trim(), value: row.value.trim() })),
          media: media.map((item) => ({ type: item.type, url: item.url.trim(), alt: item.alt?.trim() || null })),
          filters: chosen,
          version: product.version,
        }),
      });
      await onSaved();
      setNotice({ tone: "done", text: "Marka, detallar, media və filtrlər yadda saxlanıldı." });
    } catch (error) {
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      if (status === 409) {
        await onSaved();
        setNotice({ tone: "stop", text: "Məhsul bu arada dəyişib. Versiya yeniləndi, dəyişikliklərin yerindədir. Yoxlayıb yenidən saxla." });
      } else {
        setNotice({ tone: "stop", text: status === 400 ? "Server məlumatı qəbul etmədi: marka aktiv olmalı, filtr dəyəri siyahıda olmalı, URL-lər https olmalıdır." : describeError(error) });
      }
    } finally {
      setBusy(false);
    }
  }

  const move = <T,>(list: T[], index: number) => {
    const next = [...list];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    return next;
  };

  return (
    <section className="acct-card admin-form" aria-labelledby="content-title">
      <h2 id="content-title" className="acct-card__title">Marka, detallar, media və filtrlər</h2>
      {listError && <p className="acct-note acct-note--stop" role="alert">Marka və filtr siyahısı yüklənmədi: {listError}</p>}

      <label className="field admin-form__narrow">
        <span className="field__label">Marka</span>
        <select className="admin-select" value={brand} onChange={(event) => setBrand(event.target.value)} disabled={!lists}>
          <option value="">Markasız</option>
          {brandList.filter((item) => item.enabled || item.slug === brand).map((item) => (
            <option key={item.slug} value={item.slug}>{item.name}{item.enabled ? "" : " (deaktiv)"}</option>
          ))}
          {brand && lists && !chosenBrand && <option value={brand}>{brand} (tapılmadı)</option>}
        </select>
        <span className="field__hint">Siyahıda yoxdursa, <Link href="/admin/markalar" className="text-link">Markalar</Link> bölməsində əlavə et.</span>
      </label>

      <fieldset className="admin-group">
        <legend className="admin-group__title">Detal sətirləri</legend>
        <p className="field__hint">Məhsul səhifəsində cədvəl kimi görünür: məsələn “Nüvə sayı — 6”.</p>
        {details.map((row, index) => (
          <div key={index} className="admin-row">
            <input className="admin-input" aria-label={`Detal ${index + 1}, ad`} placeholder="Ad" maxLength={100} value={row.label}
              onChange={(event) => setDetails(details.map((item, at) => (at === index ? { ...item, label: event.target.value } : item)))} />
            <input className="admin-input admin-row__grow" aria-label={`Detal ${index + 1}, dəyər`} placeholder="Dəyər" maxLength={1000} value={row.value}
              onChange={(event) => setDetails(details.map((item, at) => (at === index ? { ...item, value: event.target.value } : item)))} />
            <button type="button" className="admin-icon-button" aria-label={`Detal ${index + 1}-i yuxarı qaldır`} disabled={index === 0}
              onClick={() => setDetails(move(details, index))}><ArrowUpIcon /></button>
            <button type="button" className="admin-icon-button" aria-label={`Detal ${index + 1}-i sil`}
              onClick={() => setDetails(details.filter((_, at) => at !== index))}><TrashIcon /></button>
          </div>
        ))}
        <button type="button" className="button button--ghost acct-cancel admin-add" disabled={details.length >= MAX_DETAILS}
          onClick={() => setDetails([...details, { label: "", value: "" }])}><PlusIcon /> Detal əlavə et</button>
      </fieldset>

      <fieldset className="admin-group">
        <legend className="admin-group__title">Şəkil və videolar</legend>
        <p className="field__hint">Birinci şəkil kartda və qalereyanın əvvəlində görünür. Yalnız https:// ünvanları qəbul olunur.</p>
        {media.map((item, index) => (
          <div key={index} className="admin-row admin-row--media">
            <select className="admin-select" aria-label={`Media ${index + 1}, növ`} value={item.type}
              onChange={(event) => setMedia(media.map((entry, at) => (at === index ? { ...entry, type: event.target.value as ProductMedia["type"] } : entry)))}>
              <option value="image">Şəkil</option>
              <option value="video">Video</option>
            </select>
            <input className="admin-input admin-row__grow" aria-label={`Media ${index + 1}, URL`} placeholder="https://…" maxLength={2048} value={item.url}
              aria-invalid={item.url && !isHttpsUrl(item.url) ? true : undefined}
              onChange={(event) => setMedia(media.map((entry, at) => (at === index ? { ...entry, url: event.target.value } : entry)))} />
            <input className="admin-input" aria-label={`Media ${index + 1}, alternativ mətn`} placeholder="Şəkildə nə var" maxLength={200} value={item.alt ?? ""}
              onChange={(event) => setMedia(media.map((entry, at) => (at === index ? { ...entry, alt: event.target.value } : entry)))} />
            <span className="admin-thumb" aria-hidden="true">
              {item.type === "image" && isHttpsUrl(item.url) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.url} alt="" loading="lazy" referrerPolicy="no-referrer" />
              )}
            </span>
            <button type="button" className="admin-icon-button" aria-label={`Media ${index + 1}-i yuxarı qaldır`} disabled={index === 0}
              onClick={() => setMedia(move(media, index))}><ArrowUpIcon /></button>
            <button type="button" className="admin-icon-button" aria-label={`Media ${index + 1}-i sil`}
              onClick={() => setMedia(media.filter((_, at) => at !== index))}><TrashIcon /></button>
          </div>
        ))}
        <button type="button" className="button button--ghost acct-cancel admin-add" disabled={media.length >= MAX_MEDIA}
          onClick={() => setMedia([...media, { type: "image", url: "", alt: "" }])}><PlusIcon /> Media əlavə et</button>
      </fieldset>

      <fieldset className="admin-group">
        <legend className="admin-group__title">Filtrlər</legend>
        {lists && activeFilters.length === 0 ? (
          <p className="field__hint">Aktiv filtr yoxdur. <Link href="/admin/filtrler" className="text-link">Filtrlər</Link> bölməsində yarat.</p>
        ) : (
          <div className="admin-form__grid">
            {activeFilters.map((filter) => (
              <label key={filter.key} className="field">
                <span className="field__label">{filter.name}</span>
                <select className="admin-select" value={valueFor(filter)}
                  onChange={(event) => setFilters({ ...filters, [filter.key]: event.target.value })}>
                  <option value="">Seçilməyib</option>
                  {filter.values.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      {notice && <p className={`acct-note acct-note--${notice.tone}`} role="status">{notice.text}</p>}
      <div className="admin-form__actions">
        <button type="button" className="button button--navy" onClick={save} disabled={busy || !lists}>{busy ? "Saxlanılır…" : "Məzmunu saxla"}</button>
      </div>
    </section>
  );
}
