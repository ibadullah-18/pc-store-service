"use client";

import { useCallback, useEffect, useState } from "react";
import { scheduleState, type Promotion } from "@/lib/admin-marketing";
import { adminFetch } from "@/lib/admin";
import type { StoreBanner } from "@/lib/api/types";
import { ApiRequestError, describeError } from "@/lib/api/client";
import { formatBakuDateTime } from "@/lib/format";
import { ArrowUpIcon, PlusIcon, TrashIcon } from "../icons";
import { ListSkeleton, LoadError, SectionHead, StatusPill } from "../account/area/shared";
import { BannerEditor, bannerPayload, newBannerDraft, toBannerDraft, type BannerDraft } from "./banner-editor";

type Data = { banners: StoreBanner[]; promotions: Promotion[] };
type Load = { kind: "loading" } | { kind: "ready"; data: Data } | { kind: "error"; message: string };
type Notice = { tone: "done" | "stop"; text: string } | null;

const STEP = 10;

export function AdminBanners() {
  const [state, setState] = useState<Load>({ kind: "loading" });
  const [editing, setEditing] = useState<{ banner: StoreBanner | null; draft: BannerDraft } | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [banners, promotions] = await Promise.all([
        adminFetch<StoreBanner[]>("/api/admin/banners"),
        adminFetch<Promotion[]>("/api/admin/promotions"),
      ]);
      setState({ kind: "ready", data: { banners, promotions } });
    } catch (error) {
      setState({ kind: "error", message: describeError(error) });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const banners = state.kind === "ready" ? state.data.banners : [];
  const promotions = state.kind === "ready" ? state.data.promotions : [];

  async function save(draft: BannerDraft) {
    setBusy(true);
    setNotice(null);
    const existing = editing?.banner;
    const sortOrder = existing ? existing.sortOrder : Math.min(10_000, Math.max(0, ...banners.map((item) => item.sortOrder)) + STEP);
    try {
      const body = JSON.stringify(bannerPayload(draft, sortOrder));
      if (existing) await adminFetch(`/api/admin/banners/${existing.id}`, { method: "PUT", body });
      else await adminFetch("/api/admin/banners", { method: "POST", body });
      setEditing(null);
      setNotice({ tone: "done", text: existing ? "Banner yadda saxlanıldı." : `“${draft.title.trim()}” banneri yaradıldı.` });
      await load();
    } catch (error) {
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      setNotice({
        tone: "stop",
        text: status === 404 ? "Bu banner artıq silinib." : status === 400 ? "Server məlumatı qəbul etmədi: ünvanları və seçilmiş kampaniyanı yoxla." : describeError(error),
      });
      if (status === 404) { setEditing(null); await load(); }
    } finally {
      setBusy(false);
    }
  }

  /**
   * Swaps a banner with the one above it. Orders are renumbered in steps of
   * ten first when they collide, so every move is two plain updates.
   */
  async function moveUp(index: number) {
    setBusy(true);
    setNotice(null);
    try {
      const list = banners.map((item) => ({ item, order: item.sortOrder }));
      const unique = new Set(list.map((entry) => entry.order)).size === list.length;
      if (!unique) list.forEach((entry, at) => { entry.order = (at + 1) * STEP; });
      [list[index - 1].order, list[index].order] = [list[index].order, list[index - 1].order];
      const changed = list.filter((entry) => entry.order !== entry.item.sortOrder);
      for (const entry of changed) {
        await adminFetch(`/api/admin/banners/${entry.item.id}`, {
          method: "PUT", body: JSON.stringify(bannerPayload(toBannerDraft(entry.item), entry.order)),
        });
      }
      setNotice({ tone: "done", text: "Sıra dəyişdi." });
    } catch (error) {
      setNotice({ tone: "stop", text: `Sıra tam dəyişmədi: ${describeError(error)}` });
    } finally {
      setBusy(false);
      await load();
    }
  }

  async function remove(banner: StoreBanner) {
    setBusy(true);
    setNotice(null);
    try {
      await adminFetch(`/api/admin/banners/${banner.id}`, { method: "DELETE" });
      setNotice({ tone: "done", text: `“${banner.title}” banneri silindi.` });
    } catch (error) {
      setNotice({ tone: "stop", text: error instanceof ApiRequestError && error.detail.status === 404 ? "Bu banner artıq silinib." : describeError(error) });
    } finally {
      setConfirmDelete(null);
      setBusy(false);
      await load();
    }
  }

  return (
    <div className="acct-sections">
      <SectionHead
        title="Bannerlər"
        level={1}
        lede="Ana səhifənin yuxarısındakı bannerlər, buradakı sıra ilə."
        action={!editing && <button type="button" className="button button--navy" onClick={() => { setEditing({ banner: null, draft: newBannerDraft() }); setNotice(null); }}><PlusIcon /> Yeni banner</button>}
      />
      {notice && <p className={`acct-note acct-note--${notice.tone}`} role="status">{notice.text}</p>}

      {editing && (
        <BannerEditor key={editing.banner?.id ?? "new"} initial={editing.draft} promotions={promotions} busy={busy}
          isNew={!editing.banner} onSubmit={save} onCancel={() => setEditing(null)} />
      )}

      {state.kind === "loading" && <ListSkeleton rows={3} height={84} />}
      {state.kind === "error" && <LoadError message={state.message} onRetry={load} />}
      {state.kind === "ready" && (banners.length === 0 ? (
        <div className="acct-card acct-empty"><p>Hələ banner yoxdur. Ana səhifədə banner zolağı yalnız aktiv banner olanda görünür.</p></div>
      ) : (
        <ol className="admin-banners">
          {banners.map((banner, index) => {
            const promotion = promotions.find((item) => item.id === banner.promotionId);
            const schedule = scheduleState(banner);
            return (
              <li key={banner.id} className="acct-card admin-banner">
                <span className="admin-banner__thumb" aria-hidden="true">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={banner.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer"
                    style={{ objectFit: banner.imageFit, objectPosition: `${banner.focalX}% ${banner.focalY}%` }} />
                </span>
                <div className="admin-banner__body">
                  <div className="admin-card__head">
                    <h2 className="acct-card__title">{banner.title}</h2>
                    <StatusPill tone={schedule.tone}>{schedule.label}</StatusPill>
                  </div>
                  <p className="acct-card__meta">{formatBakuDateTime(banner.startsUtc)} – {formatBakuDateTime(banner.endsUtc)}</p>
                  <p className="acct-card__meta">
                    {banner.buttonLabel ? `Düymə: “${banner.buttonLabel}” → ${banner.buttonLinkUrl}` : banner.linkUrl ? `Keçid: ${banner.linkUrl}` : "Keçid yoxdur"}
                    {promotion && <> · Kampaniya: {promotion.title}</>}
                    {banner.promotionId && !promotion && <> · Bağlı kampaniya tapılmadı</>}
                  </p>
                </div>
                <div className="admin-banner__actions">
                  <button type="button" className="admin-icon-button" aria-label={`${banner.title} bannerini yuxarı qaldır`}
                    disabled={busy || index === 0} onClick={() => moveUp(index)}><ArrowUpIcon /></button>
                  <button type="button" className="button button--ghost acct-cancel admin-small" disabled={busy}
                    onClick={() => { setEditing({ banner, draft: toBannerDraft(banner) }); setNotice(null); window.scrollTo({ top: 0 }); }}>Dəyiş</button>
                  {confirmDelete === banner.id ? (
                    <>
                      <button type="button" className="button admin-danger admin-small" disabled={busy} onClick={() => remove(banner)}>Bəli, sil</button>
                      <button type="button" className="button button--ghost acct-cancel admin-small" onClick={() => setConfirmDelete(null)} autoFocus>İmtina</button>
                    </>
                  ) : (
                    <button type="button" className="admin-icon-button" aria-label={`${banner.title} bannerini sil`} disabled={busy}
                      onClick={() => setConfirmDelete(banner.id)}><TrashIcon /></button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      ))}
    </div>
  );
}
