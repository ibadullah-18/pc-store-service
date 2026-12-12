"use client";

import { useEffect, useRef, useState, type FormEvent, type PointerEvent, type ReactNode } from "react";
import { isHttpsUrl } from "@/lib/admin-catalog";
import { bakuInputFromNow, fromBakuInput, isBannerLink, toBakuInput, type Promotion } from "@/lib/admin-marketing";
import type { StoreBanner } from "@/lib/api/types";
import { Field } from "../account/field";
import { BannerStage } from "../banner-stage";

export type BannerDraft = {
  title: string; imageUrl: string; linkUrl: string; buttonLabel: string; buttonLinkUrl: string;
  width: string; height: string; imageFit: "cover" | "contain"; focalX: number; focalY: number;
  promotionId: string; starts: string; ends: string; enabled: boolean;
};
type Errors = Partial<Record<"title" | "imageUrl" | "linkUrl" | "buttonLabel" | "buttonLinkUrl" | "size" | "starts" | "ends", string>>;

export const newBannerDraft = (): BannerDraft => ({
  title: "", imageUrl: "", linkUrl: "", buttonLabel: "", buttonLinkUrl: "", width: "", height: "", imageFit: "cover",
  focalX: 50, focalY: 50, promotionId: "", starts: bakuInputFromNow(), ends: bakuInputFromNow(30), enabled: true,
});

export const toBannerDraft = (banner: StoreBanner): BannerDraft => ({
  title: banner.title, imageUrl: banner.imageUrl, linkUrl: banner.linkUrl ?? "", buttonLabel: banner.buttonLabel ?? "",
  // The API echoes the cover link as the button link when none was stored; keep only a distinct one.
  buttonLinkUrl: banner.buttonLinkUrl && banner.buttonLinkUrl !== banner.linkUrl ? banner.buttonLinkUrl : "",
  width: banner.width?.toString() ?? "", height: banner.height?.toString() ?? "", imageFit: banner.imageFit,
  focalX: banner.focalX, focalY: banner.focalY, promotionId: banner.promotionId ?? "",
  starts: toBakuInput(banner.startsUtc), ends: toBakuInput(banner.endsUtc), enabled: banner.enabled,
});

const size = (text: string) => (/^\d{1,4}$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= 8192 ? Number(text) : null);

function validate(draft: BannerDraft): Errors {
  const errors: Errors = {};
  if (!draft.title.trim()) errors.title = "Başlıq yaz: şəklin alternativ mətni kimi də istifadə olunur.";
  if (!isHttpsUrl(draft.imageUrl)) errors.imageUrl = "Şəklin https:// ilə başlayan tam ünvanı lazımdır.";
  if (draft.linkUrl.trim() && !isBannerLink(draft.linkUrl)) errors.linkUrl = "https:// ünvan və ya / ilə başlayan sayt daxili yol, məsələn /mehsullar.";
  if (draft.buttonLinkUrl.trim() && !isBannerLink(draft.buttonLinkUrl)) errors.buttonLinkUrl = "https:// ünvan və ya / ilə başlayan sayt daxili yol.";
  if (draft.buttonLinkUrl.trim() && !draft.buttonLabel.trim()) errors.buttonLabel = "Düymə keçidi varsa, düymə mətnini də yaz.";
  if (draft.buttonLabel.trim() && !draft.buttonLinkUrl.trim() && !draft.linkUrl.trim()) errors.buttonLinkUrl = "Düymə üçün keçid yaz və ya bannerin keçidini doldur.";
  const hasWidth = Boolean(draft.width.trim());
  const hasHeight = Boolean(draft.height.trim());
  if (hasWidth !== hasHeight) errors.size = "En və hündürlüyü birlikdə yaz və ya ikisini də boş burax.";
  else if (hasWidth && (size(draft.width) === null || size(draft.height) === null)) errors.size = "Ölçülər 1 ilə 8192 piksel arasında olmalıdır.";
  const starts = fromBakuInput(draft.starts);
  const ends = fromBakuInput(draft.ends);
  if (!starts) errors.starts = "Başlama vaxtını seç.";
  if (!ends) errors.ends = "Bitmə vaxtını seç.";
  else if (starts && new Date(ends) <= new Date(starts)) errors.ends = "Bitmə vaxtı başlamadan sonra olmalıdır.";
  return errors;
}

export function bannerPayload(draft: BannerDraft, sortOrder: number) {
  return {
    title: draft.title.trim(), imageUrl: draft.imageUrl.trim(), linkUrl: draft.linkUrl.trim() || null,
    buttonLabel: draft.buttonLabel.trim() || null, buttonLinkUrl: draft.buttonLinkUrl.trim() || null,
    width: size(draft.width), height: size(draft.height), imageFit: draft.imageFit, focalX: draft.focalX, focalY: draft.focalY,
    promotionId: draft.promotionId || null, startsUtc: fromBakuInput(draft.starts), endsUtc: fromBakuInput(draft.ends),
    enabled: draft.enabled, sortOrder,
  };
}

/** Form plus live desktop and mobile previews built from the storefront banner itself. */
export function BannerEditor({ initial, promotions, busy, isNew, onSubmit, onCancel }: {
  initial: BannerDraft; promotions: Promotion[]; busy: boolean; isNew: boolean;
  onSubmit: (draft: BannerDraft) => void; onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [ratio, setRatio] = useState<{ width: number; height: number } | null>(null);
  const set = (patch: Partial<BannerDraft>) => setDraft({ ...draft, ...patch });

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = validate(draft);
    setErrors(found);
    if (Object.keys(found).length === 0) onSubmit(draft);
  }

  /** Clicking the image picks the point that stays in view when the banner is cropped. */
  function pickFocus(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    set({
      focalX: Math.round(Math.min(100, Math.max(0, ((event.clientX - box.left) / box.width) * 100))),
      focalY: Math.round(Math.min(100, Math.max(0, ((event.clientY - box.top) / box.height) * 100))),
    });
  }

  const preview: StoreBanner = {
    id: "preview", title: draft.title || "Banner", imageUrl: draft.imageUrl.trim(), linkUrl: draft.linkUrl.trim() || null,
    startsUtc: "", endsUtc: "", enabled: true, sortOrder: 0, width: size(draft.width), height: size(draft.height),
    imageFit: draft.imageFit, focalX: draft.focalX, focalY: draft.focalY, buttonLabel: draft.buttonLabel.trim() || null,
    buttonLinkUrl: draft.buttonLabel.trim() ? draft.buttonLinkUrl.trim() || draft.linkUrl.trim() || null : null, promotionId: null,
  };
  const canPreview = isHttpsUrl(draft.imageUrl);

  return (
    <form className="acct-card admin-form" onSubmit={submit} noValidate aria-labelledby="banner-form">
      <h2 id="banner-form" className="acct-card__title">{isNew ? "Yeni banner" : `“${initial.title}” bannerini dəyiş`}</h2>
      <div className="acct-form__row">
        <Field label="Başlıq" hint="Görünmür; ekran oxuyucuları və axtarış üçün şəklin təsviridir." value={draft.title} error={errors.title}
          maxLength={120} autoFocus onChange={(event) => set({ title: event.target.value })} />
        <Field label="Şəklin ünvanı" placeholder="https://…" value={draft.imageUrl} error={errors.imageUrl} maxLength={2048}
          onChange={(event) => { set({ imageUrl: event.target.value }); setRatio(null); }} />
      </div>

      <div className="admin-banner-layout">
        <div className="admin-form">
          <fieldset className="admin-group">
            <legend className="admin-group__title">Şəklin yerləşməsi</legend>
            <div className="choice__options">
              {([["cover", "Doldur (kəsilə bilər)"], ["contain", "Tam göstər"]] as const).map(([value, label]) => (
                <label key={value} className="choice__option">
                  <input type="radio" name="banner-fit" checked={draft.imageFit === value} onChange={() => set({ imageFit: value })} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            <div className="acct-form__row">
              <Field label="En, px" inputMode="numeric" value={draft.width} maxLength={4} onChange={(event) => set({ width: event.target.value })} />
              <Field label="Hündürlük, px" inputMode="numeric" value={draft.height} maxLength={4} onChange={(event) => set({ height: event.target.value })} />
            </div>
            {errors.size && <p className="field__error" role="alert">{errors.size}</p>}
            <p className="field__hint">
              Ölçü bannerin nisbətini təyin edir; boş qalsa 3:1 olur.
              {ratio && !(draft.width && draft.height) && (
                <> Şəklin öz ölçüsü {ratio.width}×{ratio.height}.{" "}
                  <button type="button" className="text-link admin-link-button" onClick={() => set({ width: String(ratio.width), height: String(ratio.height) })}>Bunu istifadə et</button>
                </>
              )}
            </p>
          </fieldset>

          <fieldset className="admin-group">
            <legend className="admin-group__title">Fokus nöqtəsi</legend>
            <p className="field__hint">Şəkil kəsiləndə görünən qalacaq yer. Şəklin üzərinə klikləyib seç və ya rəqəmləri dəyiş.</p>
            {canPreview && (
              <div className="admin-focus" onPointerDown={pickFocus} role="presentation">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={draft.imageUrl.trim()} alt="" referrerPolicy="no-referrer"
                  onLoad={(event) => setRatio({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} />
                <span className="admin-focus__dot" style={{ left: `${draft.focalX}%`, top: `${draft.focalY}%` }} aria-hidden="true" />
              </div>
            )}
            <div className="acct-form__row">
              <label className="field"><span className="field__label">Üfüqi: {draft.focalX}%</span>
                <input type="range" min={0} max={100} value={draft.focalX} onChange={(event) => set({ focalX: Number(event.target.value) })} /></label>
              <label className="field"><span className="field__label">Şaquli: {draft.focalY}%</span>
                <input type="range" min={0} max={100} value={draft.focalY} onChange={(event) => set({ focalY: Number(event.target.value) })} /></label>
            </div>
          </fieldset>

          <fieldset className="admin-group">
            <legend className="admin-group__title">Keçid və düymə</legend>
            <Field label="Bannerin keçidi" hint="Bütün banner klikləndikdə açılır. Məsələn /mehsullar?category=component." placeholder="/mehsullar"
              value={draft.linkUrl} error={errors.linkUrl} maxLength={2048} onChange={(event) => set({ linkUrl: event.target.value })} />
            <div className="acct-form__row">
              <Field label="Düymə mətni" placeholder="Endirimlərə bax" value={draft.buttonLabel} error={errors.buttonLabel} maxLength={60}
                onChange={(event) => set({ buttonLabel: event.target.value })} />
              <Field label="Düymənin keçidi" hint="Boş qalsa bannerin keçidi istifadə olunur." value={draft.buttonLinkUrl}
                error={errors.buttonLinkUrl} maxLength={2048} onChange={(event) => set({ buttonLinkUrl: event.target.value })} />
            </div>
          </fieldset>

          <fieldset className="admin-group">
            <legend className="admin-group__title">Plan</legend>
            <div className="acct-form__row">
              <Field label="Başlayır (Bakı vaxtı)" type="datetime-local" value={draft.starts} error={errors.starts}
                onChange={(event) => set({ starts: event.target.value })} />
              <Field label="Bitir (Bakı vaxtı)" type="datetime-local" value={draft.ends} error={errors.ends}
                onChange={(event) => set({ ends: event.target.value })} />
            </div>
            <label className="field">
              <span className="field__label">Kampaniya</span>
              <select className="admin-select" value={draft.promotionId} onChange={(event) => set({ promotionId: event.target.value })}>
                <option value="">Bağlı deyil</option>
                {promotions.map((item) => <option key={item.id} value={item.id}>{item.title}{item.code ? ` (${item.code})` : ""}</option>)}
              </select>
              <span className="field__hint">Bağlanan banner yalnız kampaniya aktiv olanda və limiti dolmayanda görünür.</span>
            </label>
            <label className="admin-check">
              <input type="checkbox" checked={draft.enabled} onChange={(event) => set({ enabled: event.target.checked })} />
              <span><strong>Aktiv</strong><span>Söndürülmüş banner tarixindən asılı olmayaraq görünmür.</span></span>
            </label>
          </fieldset>
        </div>

        <aside className="admin-preview" aria-label="Önizləmə">
          <h3 className="admin-group__title">Masaüstü</h3>
          {canPreview ? <Scaled width={1200}><BannerStage banners={[preview]} /></Scaled>
            : <p className="admin-empty">Şəklin ünvanını yazanda önizləmə görünəcək.</p>}
          <h3 className="admin-group__title">Mobil</h3>
          {canPreview && <Scaled width={343} mobile><BannerStage banners={[preview]} /></Scaled>}
        </aside>
      </div>

      <div className="admin-form__actions">
        <button type="submit" className="button button--navy" disabled={busy}>{busy ? "Saxlanılır…" : isNew ? "Banneri yarat" : "Saxla"}</button>
        <button type="button" className="button button--ghost acct-cancel" onClick={onCancel}>İmtina</button>
      </div>
    </form>
  );
}

/** Renders children at a real page width and scales them down to the frame, so crops match the storefront. */
function Scaled({ width, mobile = false, children }: { width: number; mobile?: boolean; children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ scale: 0, height: 0 });

  useEffect(() => {
    const outer = frame.current;
    const content = inner.current;
    if (!outer || !content) return;
    const measure = () => {
      const scale = outer.clientWidth / width;
      setBox({ scale, height: content.offsetHeight * scale });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(outer);
    observer.observe(content);
    return () => observer.disconnect();
  }, [width]);

  return (
    <div ref={frame} className={`admin-preview__frame${mobile ? " admin-preview__frame--mobile" : ""}`} style={{ height: box.height || undefined }} inert>
      <div ref={inner} style={{ width, transform: `scale(${box.scale})`, transformOrigin: "top left", visibility: box.scale ? "visible" : "hidden" }}>
        {children}
      </div>
    </div>
  );
}
