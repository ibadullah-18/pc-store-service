"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { isHttpsUrl } from "@/lib/admin-catalog";
import { isBannerLink } from "@/lib/admin-marketing";
import { adminFetch } from "@/lib/admin";
import { normalizePhone } from "@/lib/account";
import type { FooterLink, StoreFooter, StoreSettings } from "@/lib/api/types";
import { ApiRequestError, describeError } from "@/lib/api/client";
import { Field } from "../account/field";
import { ArrowUpIcon, PlusIcon, TrashIcon } from "../icons";
import { ListSkeleton, LoadError, SectionHead } from "../account/area/shared";

type Load = { kind: "loading" } | { kind: "ready"; settings: StoreSettings; footer: StoreFooter } | { kind: "error"; message: string };
type Notice = { tone: "done" | "stop"; text: string } | null;

export function AdminSiteSettings() {
  const [state, setState] = useState<Load>({ kind: "loading" });

  const load = useCallback(async () => {
    try {
      const [settings, footer] = await Promise.all([
        adminFetch<StoreSettings>("/api/store/settings"),
        adminFetch<StoreFooter>("/api/admin/site/footer"),
      ]);
      setState({ kind: "ready", settings, footer });
    } catch (error) {
      setState({ kind: "error", message: describeError(error) });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <div className="acct-sections">
      <SectionHead title="Sayt ayarları" level={1} lede="Mağazanın adı, əlaqə nömrəsi və saytın altındakı footer." />
      {state.kind === "loading" && <ListSkeleton rows={2} height={220} />}
      {state.kind === "error" && <LoadError message={state.message} onRetry={load} />}
      {state.kind === "ready" && (
        <>
          <BrandCard initial={state.settings} />
          <FooterCard initial={state.footer} />
        </>
      )}
    </div>
  );
}

function BrandCard({ initial }: { initial: StoreSettings }) {
  const [draft, setDraft] = useState({
    storeName: initial.storeName, logoUrl: initial.logoUrl ?? "", faviconUrl: initial.faviconUrl ?? "", whatsApp: initial.whatsAppNumber ?? "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof draft, string>>>({});
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof draft>) => setDraft({ ...draft, ...patch });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: typeof errors = {};
    if (!draft.storeName.trim()) found.storeName = "Mağazanın adını yaz.";
    if (draft.logoUrl.trim() && !isHttpsUrl(draft.logoUrl)) found.logoUrl = "https:// ilə başlayan tam ünvan və ya boş.";
    if (draft.faviconUrl.trim() && !isHttpsUrl(draft.faviconUrl)) found.faviconUrl = "https:// ilə başlayan tam ünvan və ya boş.";
    if (draft.whatsApp.trim() && !normalizePhone(draft.whatsApp)) found.whatsApp = "Nömrəni 050 123 45 67 və ya +994501234567 kimi yaz.";
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setNotice(null);
    try {
      await adminFetch("/api/admin/store/settings", {
        method: "PUT",
        body: JSON.stringify({
          storeName: draft.storeName.trim(), logoUrl: draft.logoUrl.trim() || null,
          faviconUrl: draft.faviconUrl.trim() || null, whatsAppNumber: draft.whatsApp.trim() || null,
        }),
      });
      const saved = await adminFetch<StoreSettings>("/api/store/settings");
      setDraft({ storeName: saved.storeName, logoUrl: saved.logoUrl ?? "", faviconUrl: saved.faviconUrl ?? "", whatsApp: saved.whatsAppNumber ?? "" });
      setNotice({ tone: "done", text: "Ayarlar yadda saxlanıldı." });
    } catch (error) {
      const fields = error instanceof ApiRequestError ? error.detail.fieldErrors : null;
      if (fields) {
        setErrors({ logoUrl: fields.LogoUrl?.[0], faviconUrl: fields.FaviconUrl?.[0], whatsApp: fields.WhatsAppNumber?.[0] });
      } else {
        setNotice({ tone: "stop", text: describeError(error) });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="acct-card admin-form" onSubmit={submit} noValidate aria-labelledby="brand-title">
      <h2 id="brand-title" className="acct-card__title">Mağaza</h2>
      {notice && <p className={`acct-note acct-note--${notice.tone}`} role="status">{notice.text}</p>}
      <div className="acct-form__row">
        <Field label="Mağazanın adı" value={draft.storeName} error={errors.storeName} maxLength={120}
          onChange={(event) => set({ storeName: event.target.value })} />
        <Field label="WhatsApp nömrəsi" hint="Məhsul və servis səhifələrindəki “WhatsApp ilə yaz” düyməsi bu nömrəyə yazır."
          inputMode="tel" placeholder="050 123 45 67" value={draft.whatsApp} error={errors.whatsApp} maxLength={40}
          onChange={(event) => set({ whatsApp: event.target.value })} />
      </div>
      <div className="acct-form__row">
        <Field label="Loqonun ünvanı" placeholder="https://…" value={draft.logoUrl} error={errors.logoUrl} maxLength={2048}
          onChange={(event) => set({ logoUrl: event.target.value })} />
        <Field label="Saytın ikonu (favicon)" placeholder="https://…" value={draft.faviconUrl} error={errors.faviconUrl} maxLength={2048}
          onChange={(event) => set({ faviconUrl: event.target.value })} />
      </div>
      {(isHttpsUrl(draft.logoUrl) || isHttpsUrl(draft.faviconUrl)) && (
        <div className="admin-brand-preview" aria-label="Şəkillərin önizləməsi">
          {/* eslint-disable @next/next/no-img-element */}
          {isHttpsUrl(draft.logoUrl) && <img src={draft.logoUrl.trim()} alt="Loqo" referrerPolicy="no-referrer" className="admin-brand-preview__logo" />}
          {isHttpsUrl(draft.faviconUrl) && <img src={draft.faviconUrl.trim()} alt="İkon" referrerPolicy="no-referrer" className="admin-brand-preview__icon" />}
          {/* eslint-enable @next/next/no-img-element */}
        </div>
      )}
      <p className="field__hint">Ad, loqo və ikon saytın başlığında, menyuda və footerdə görünür. Dəyişiklik saytda bir dəqiqəyə qədər gecikmə ilə yenilənir.</p>
      <div className="admin-form__actions">
        <button type="submit" className="button button--navy" disabled={busy}>{busy ? "Saxlanılır…" : "Saxla"}</button>
      </div>
    </form>
  );
}

type FooterDraft = { phones: string[]; email: string; address: string; socialLinks: FooterLink[]; links: FooterLink[] };
type LinkError = { label?: string; url?: string };
type FooterErrors = { phones?: Record<number, string>; email?: string; socialLinks?: Record<number, LinkError>; links?: Record<number, LinkError> };

function linkErrors(links: FooterLink[], externalOnly: boolean) {
  const found: Record<number, LinkError> = {};
  links.forEach((link, index) => {
    const error: LinkError = {};
    if (!link.label.trim()) error.label = "Keçidin adını yaz.";
    if (!link.url.trim()) error.url = "Ünvanı yaz.";
    else if (externalOnly ? !isHttpsUrl(link.url) : !isBannerLink(link.url)) {
      error.url = externalOnly ? "Ünvan https:// ilə başlamalıdır." : "https:// ünvan və ya / ilə başlayan yol, məsələn /servis.";
    }
    if (error.label || error.url) found[index] = error;
  });
  return Object.keys(found).length ? found : undefined;
}

function FooterCard({ initial }: { initial: StoreFooter }) {
  const [draft, setDraft] = useState<FooterDraft>({
    phones: initial.phones ?? [], email: initial.email ?? "", address: initial.address ?? "",
    socialLinks: initial.socialLinks ?? [], links: initial.links ?? [],
  });
  const [errors, setErrors] = useState<FooterErrors>({});
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<FooterDraft>) => setDraft({ ...draft, ...patch });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const phones = draft.phones.map((phone) => phone.trim()).filter(Boolean);
    const phoneErrors: Record<number, string> = {};
    phones.forEach((phone, index) => { if (!normalizePhone(phone)) phoneErrors[index] = "Nömrəni 012 345 67 89 və ya +994… kimi yaz."; });
    const found: FooterErrors = {
      phones: Object.keys(phoneErrors).length ? phoneErrors : undefined,
      email: draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim()) ? "E-poçt ünvanını yoxla." : undefined,
      socialLinks: linkErrors(draft.socialLinks, true),
      links: linkErrors(draft.links, false),
    };
    setDraft({ ...draft, phones });
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    setBusy(true);
    setNotice(null);
    try {
      await adminFetch("/api/admin/site/footer", {
        method: "PUT",
        body: JSON.stringify({
          phones, email: draft.email.trim() || null, address: draft.address.trim() || null,
          socialLinks: draft.socialLinks, links: draft.links,
        }),
      });
      const saved = await adminFetch<StoreFooter>("/api/admin/site/footer");
      setDraft({ phones: saved.phones ?? [], email: saved.email ?? "", address: saved.address ?? "", socialLinks: saved.socialLinks ?? [], links: saved.links ?? [] });
      setNotice({ tone: "done", text: "Footer yadda saxlanıldı." });
    } catch (error) {
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      setNotice({ tone: "stop", text: status === 400 ? "Server məlumatı qəbul etmədi. Nömrələri və keçidləri yoxla." : describeError(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="acct-card admin-form" onSubmit={submit} noValidate aria-labelledby="footer-title">
      <h2 id="footer-title" className="acct-card__title">Footer</h2>
      {notice && <p className={`acct-note acct-note--${notice.tone}`} role="status">{notice.text}</p>}

      <fieldset className="admin-group">
        <legend className="admin-group__title">Əlaqə</legend>
        {draft.phones.map((phone, index) => (
          <div key={index} className="admin-row admin-row--phone">
            <Field label={`Telefon ${index + 1}`} inputMode="tel" value={phone} error={errors.phones?.[index]} maxLength={40}
              onChange={(event) => set({ phones: draft.phones.map((item, at) => (at === index ? event.target.value : item)) })} />
            <button type="button" className="admin-icon-button" aria-label={`Telefon ${index + 1} sil`}
              onClick={() => set({ phones: draft.phones.filter((_, at) => at !== index) })}><TrashIcon /></button>
          </div>
        ))}
        {draft.phones.length < 10 && (
          <button type="button" className="button button--ghost acct-cancel admin-small" onClick={() => set({ phones: [...draft.phones, ""] })}>
            <PlusIcon /> Telefon əlavə et
          </button>
        )}
        <div className="acct-form__row">
          <Field label="E-poçt" type="email" value={draft.email} error={errors.email} maxLength={254}
            onChange={(event) => set({ email: event.target.value })} />
          <Field label="Ünvan" value={draft.address} maxLength={400} onChange={(event) => set({ address: event.target.value })} />
        </div>
      </fieldset>

      <LinkList title="Sosial şəbəkələr" hint="Yalnız https:// ünvanlar, məsələn Instagram səhifəsi." placeholder="https://instagram.com/…"
        links={draft.socialLinks} errors={errors.socialLinks} onChange={(socialLinks) => set({ socialLinks })} />
      <LinkList title="Məlumat keçidləri" hint="Dərc olunmuş səhifələr burada avtomatik görünür; əlavə keçidləri buraya yaz."
        placeholder="/servis və ya https://…" links={draft.links} errors={errors.links} onChange={(links) => set({ links })} />

      <div className="admin-form__actions">
        <button type="submit" className="button button--navy" disabled={busy}>{busy ? "Saxlanılır…" : "Footeri saxla"}</button>
      </div>
    </form>
  );
}

function LinkList({ title, hint, placeholder, links, errors, onChange }: {
  title: string; hint: string; placeholder: string; links: FooterLink[]; errors?: Record<number, LinkError>;
  onChange: (links: FooterLink[]) => void;
}) {
  const update = (index: number, patch: Partial<FooterLink>) => onChange(links.map((link, at) => (at === index ? { ...link, ...patch } : link)));
  const move = (index: number) => onChange(links.map((link, at) => (at === index - 1 ? links[index] : at === index ? links[index - 1] : link)));

  return (
    <fieldset className="admin-group">
      <legend className="admin-group__title">{title}</legend>
      <p className="field__hint">{hint}</p>
      {links.map((link, index) => (
        <div key={index} className="admin-row admin-row--link">
          <Field label="Ad" value={link.label} maxLength={80} error={errors?.[index]?.label} onChange={(event) => update(index, { label: event.target.value })} />
          <Field label="Ünvan" placeholder={placeholder} value={link.url} maxLength={2048} error={errors?.[index]?.url} onChange={(event) => update(index, { url: event.target.value })} />
          <button type="button" className="admin-icon-button" aria-label={`${link.label || "Keçidi"} yuxarı qaldır`} disabled={index === 0}
            onClick={() => move(index)}><ArrowUpIcon /></button>
          <button type="button" className="admin-icon-button" aria-label={`${link.label || "Keçidi"} sil`}
            onClick={() => onChange(links.filter((_, at) => at !== index))}><TrashIcon /></button>
        </div>
      ))}
      {links.length < 30 && (
        <button type="button" className="button button--ghost acct-cancel admin-small" onClick={() => onChange([...links, { label: "", url: "" }])}>
          <PlusIcon /> Keçid əlavə et
        </button>
      )}
    </fieldset>
  );
}
