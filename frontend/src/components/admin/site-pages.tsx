"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { SLUG_PATTERN, slugify } from "@/lib/admin-catalog";
import { adminFetch } from "@/lib/admin";
import type { SitePage, SitePageSummary } from "@/lib/api/types";
import { ApiRequestError, describeError } from "@/lib/api/client";
import { formatBakuDateTime } from "@/lib/format";
import { Field } from "../account/field";
import { PageBody } from "../page-body";
import { PlusIcon } from "../icons";
import { ListSkeleton, LoadError, SectionHead, StatusPill } from "../account/area/shared";

type Load = { kind: "loading" } | { kind: "ready"; data: SitePageSummary[] } | { kind: "error"; message: string };
type Notice = { tone: "done" | "stop"; text: string } | null;
/** `stamp` is the updatedUtc the editor opened with; saving checks it to avoid overwriting someone else's edit. */
type Draft = { isNew: boolean; slug: string; slugTouched: boolean; title: string; body: string; published: boolean; stamp: string | null };
type Errors = Partial<Record<"slug" | "title" | "body", string>>;

const BODY_LIMIT = 40_000;

export function AdminSitePages() {
  const [state, setState] = useState<Load>({ kind: "loading" });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);

  const load = useCallback(async () => {
    try {
      setState({ kind: "ready", data: await adminFetch<SitePageSummary[]>("/api/admin/site/pages") });
    } catch (error) {
      setState({ kind: "error", message: describeError(error) });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const pages = state.kind === "ready" ? state.data : [];

  function start(next: Draft) {
    setDraft(next);
    setErrors({});
    setPreview(false);
    setNotice(null);
    window.scrollTo({ top: 0 });
  }

  async function open(slug: string) {
    setBusy(true);
    try {
      const page = await adminFetch<SitePage>(`/api/admin/site/pages/${slug}`);
      start({ isNew: false, slug, slugTouched: true, title: page.title, body: page.body, published: page.published, stamp: page.updatedUtc });
    } catch (error) {
      setNotice({ tone: "stop", text: describeError(error) });
    } finally {
      setBusy(false);
    }
  }

  async function save(published: boolean) {
    if (!draft) return;
    const found: Errors = {};
    if (draft.isNew && (!SLUG_PATTERN.test(draft.slug) || draft.slug.length > 60)) found.slug = "Kiçik latın hərfləri, rəqəmlər və tire; 60 simvola qədər.";
    else if (draft.isNew && pages.some((page) => page.slug === draft.slug)) found.slug = "Bu ünvanla səhifə artıq var. Başqa ünvan seç və ya mövcud səhifəni dəyiş.";
    if (!draft.title.trim()) found.title = "Səhifənin başlığını yaz.";
    if (!draft.body.trim()) found.body = "Səhifənin mətnini yaz.";
    setErrors(found);
    if (Object.keys(found).length > 0) { setPreview(false); return; }

    setBusy(true);
    setNotice(null);
    try {
      // The API has no version check, so compare the last update time before overwriting.
      const current = await adminFetch<SitePage>(`/api/admin/site/pages/${draft.slug}`).catch((error) => {
        if (error instanceof ApiRequestError && error.detail.status === 404) return null;
        throw error;
      });
      if (draft.isNew ? current !== null : current?.updatedUtc !== draft.stamp) {
        if (current) {
          setDraft({ ...draft, isNew: false, title: current.title, body: current.body, published: current.published, stamp: current.updatedUtc });
        }
        setNotice({ tone: "stop", text: "Səhifəni bu arada başqası dəyişib. Son variant yükləndi; dəyişikliklərini yenidən et." });
        await load();
        return;
      }
      await adminFetch(`/api/admin/site/pages/${draft.slug}`, {
        method: "PUT", body: JSON.stringify({ title: draft.title.trim(), body: draft.body, published }),
      });
      const saved = await adminFetch<SitePage>(`/api/admin/site/pages/${draft.slug}`);
      setDraft({ ...draft, isNew: false, published: saved.published, stamp: saved.updatedUtc });
      setNotice({
        tone: "done",
        text: published && !draft.published ? "Səhifə dərc olundu və footerdə görünür."
          : !published && draft.published ? "Səhifə dərcdən çıxarıldı; artıq saytda görünmür."
          : published ? "Dəyişikliklər saytda yayımlandı." : "Qaralama yadda saxlanıldı.",
      });
      await load();
    } catch (error) {
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      setNotice({ tone: "stop", text: status === 400 ? "Server məlumatı qəbul etmədi. Başlığı və mətnin uzunluğunu yoxla." : describeError(error) });
    } finally {
      setBusy(false);
    }
  }

  const set = (patch: Partial<Draft>) => draft && setDraft({ ...draft, ...patch });

  return (
    <div className="acct-sections">
      <SectionHead
        title="Səhifələr"
        level={1}
        lede="İstifadə şərtləri, çatdırılma və digər mətn səhifələri. Dərc olunan səhifə footerdəki “Məlumat” siyahısına düşür."
        action={!draft && (
          <button type="button" className="button button--navy"
            onClick={() => start({ isNew: true, slug: "", slugTouched: false, title: "", body: "", published: false, stamp: null })}>
            <PlusIcon /> Yeni səhifə
          </button>
        )}
      />
      {notice && <p className={`acct-note acct-note--${notice.tone}`} role="status">{notice.text}</p>}

      {draft && (
        <form className="acct-card admin-form" onSubmit={(event: FormEvent) => { event.preventDefault(); void save(draft.published); }} noValidate aria-labelledby="page-form">
          <div className="admin-card__head">
            <h2 id="page-form" className="acct-card__title">{draft.isNew ? "Yeni səhifə" : draft.title || draft.slug}</h2>
            {!draft.isNew && <StatusPill tone={draft.published ? "done" : "stop"}>{draft.published ? "Dərc olunub" : "Qaralama"}</StatusPill>}
          </div>
          {draft.stamp && <p className="acct-card__meta">Son yenilənmə: {formatBakuDateTime(draft.stamp)}</p>}
          <div className="acct-form__row">
            <Field label="Başlıq" value={draft.title} error={errors.title} maxLength={160} autoFocus={draft.isNew}
              onChange={(event) => set({ title: event.target.value, slug: draft.slugTouched ? draft.slug : slugify(event.target.value).slice(0, 60) })} />
            <Field label="Ünvan" hint={draft.isNew ? `Saytda /sehife/${draft.slug || "…"} olacaq. Sonra dəyişmək olmur.` : `/sehife/${draft.slug}`}
              value={draft.slug} error={errors.slug} maxLength={60} disabled={!draft.isNew}
              onChange={(event) => set({ slug: event.target.value.toLowerCase(), slugTouched: true })} />
          </div>

          <div className="admin-tabs" role="tablist" aria-label="Mətn rejimi">
            <button type="button" role="tab" aria-selected={!preview} className="admin-tabs__tab" onClick={() => setPreview(false)}>Mətn</button>
            <button type="button" role="tab" aria-selected={preview} className="admin-tabs__tab" onClick={() => setPreview(true)}>Önizləmə</button>
          </div>
          {preview ? (
            <div className="admin-page-preview">
              <h1 className="site-page__title">{draft.title || "Başlıq"}</h1>
              {draft.body.trim() ? <PageBody text={draft.body} /> : <p className="admin-empty">Mətn hələ boşdur.</p>}
            </div>
          ) : (
            <div className="field" data-invalid={errors.body ? true : undefined}>
              <label htmlFor="page-body" className="field__label">Mətn</label>
              <textarea id="page-body" className="admin-textarea admin-textarea--page" rows={16} maxLength={BODY_LIMIT} value={draft.body}
                aria-invalid={errors.body ? true : undefined} aria-describedby="page-body-hint"
                onChange={(event) => set({ body: event.target.value })} />
              <span id="page-body-hint" className="field__hint">
                Boş sətir yeni abzas başladır. “## ” ilə başlayan sətir başlıq, “- ” ilə başlayan sətirlər siyahı olur.
                {" "}{draft.body.length.toLocaleString("az")} / {BODY_LIMIT.toLocaleString("az")}
              </span>
              {errors.body && <span className="field__error" role="alert">{errors.body}</span>}
            </div>
          )}

          {draft.published && <p className="field__hint">Bu səhifə dərc olunub: saxladığın dəyişiklik saytda dərhal görünəcək.</p>}
          <div className="admin-form__actions">
            {draft.published ? (
              <>
                <button type="submit" className="button button--navy" disabled={busy}>{busy ? "Saxlanılır…" : "Dəyişiklikləri yayımla"}</button>
                <button type="button" className="button button--ghost acct-cancel" disabled={busy} onClick={() => save(false)}>Dərcdən çıxar</button>
              </>
            ) : (
              <>
                <button type="button" className="button button--navy" disabled={busy} onClick={() => save(true)}>{busy ? "Saxlanılır…" : "Dərc et"}</button>
                <button type="submit" className="button button--ghost acct-cancel" disabled={busy}>Qaralama kimi saxla</button>
              </>
            )}
            {!draft.isNew && draft.published && <Link href={`/sehife/${draft.slug}`} className="text-link" target="_blank">Saytda bax</Link>}
            <button type="button" className="button button--ghost acct-cancel" onClick={() => { setDraft(null); setNotice(null); }}>Bağla</button>
          </div>
        </form>
      )}

      {state.kind === "loading" && <ListSkeleton rows={3} height={56} />}
      {state.kind === "error" && <LoadError message={state.message} onRetry={load} />}
      {state.kind === "ready" && (pages.length === 0 ? (
        <div className="acct-card acct-empty"><p>Hələ səhifə yoxdur. İstifadə şərtləri ilə başla.</p></div>
      ) : (
        <div className="acct-card admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th scope="col">Səhifə</th><th scope="col">Ünvan</th><th scope="col">Vəziyyət</th><th scope="col"><span className="visually-hidden">Əməliyyatlar</span></th></tr>
            </thead>
            <tbody>
              {pages.map((page) => (
                <tr key={page.slug}>
                  <th scope="row" className="admin-table__wrap">{page.title}</th>
                  <td><code>/sehife/{page.slug}</code></td>
                  <td><StatusPill tone={page.published ? "done" : "stop"}>{page.published ? "Dərc olunub" : "Qaralama"}</StatusPill></td>
                  <td className="admin-table__actions">
                    <button type="button" className="button button--ghost acct-cancel admin-small" disabled={busy} onClick={() => open(page.slug)}>Dəyiş</button>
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
