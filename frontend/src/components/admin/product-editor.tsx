"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { amountText, categoryOptions, parseAmount, SKU_PATTERN, type AdminProduct } from "@/lib/admin-catalog";
import { adminFetch } from "@/lib/admin";
import type { ProductCategory } from "@/lib/api/types";
import { ApiRequestError, describeError } from "@/lib/api/client";
import { Field } from "../account/field";
import { ChevronIcon } from "../icons";
import { ListSkeleton, LoadError, SectionHead, StatusPill } from "../account/area/shared";
import { ProductContent } from "./product-content";
import { PcSpecCard } from "./pc-spec";

type Draft = { sku: string; name: string; category: ProductCategory; price: string; stock: string; published: boolean; description: string };
type Errors = Partial<Record<keyof Draft, string>>;
type Notice = { tone: "done" | "stop"; text: string } | null;

const emptyDraft: Draft = { sku: "", name: "", category: "component", price: "", stock: "0", published: false, description: "" };

const toDraft = (product: AdminProduct): Draft => ({
  sku: product.sku, name: product.name, category: product.category, price: amountText(product.priceMinor),
  stock: String(product.stock), published: product.published, description: product.description ?? "",
});

function validate(draft: Draft): Errors {
  const errors: Errors = {};
  if (!draft.sku.trim()) errors.sku = "SKU yaz.";
  else if (!SKU_PATTERN.test(draft.sku.trim())) errors.sku = "Yalnız hərf, rəqəm, nöqtə, tire və alt xətt; hərf və ya rəqəmlə başlamalıdır.";
  if (!draft.name.trim()) errors.name = "Məhsulun adını yaz.";
  if (parseAmount(draft.price) === null) errors.price = "Qiyməti manatla yaz, məsələn 389 və ya 389,90.";
  if (!/^\d{1,9}$/.test(draft.stock.trim())) errors.stock = "Stok 0 və ya müsbət tam ədəd olmalıdır.";
  return errors;
}

const payload = (draft: Draft, version?: number) => JSON.stringify({
  sku: draft.sku.trim(), name: draft.name.trim(), category: draft.category, priceMinor: parseAmount(draft.price),
  stock: Number(draft.stock.trim()), published: draft.published, description: draft.description.trim() || null,
  ...(version ? { version } : {}),
});

/** /admin/mehsullar/yeni: the basic fields only; content and PC data follow once the product exists. */
export function NewProduct() {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found = validate(draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const created = await adminFetch<AdminProduct>("/api/admin/catalog/products", { method: "POST", body: payload(draft) });
      router.replace(`/admin/mehsullar/${created.id}?yaradildi=1`);
    } catch (error) {
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      if (status === 409) setErrors({ sku: "Bu SKU artıq başqa məhsulda istifadə olunur." });
      else setNotice({ tone: "stop", text: status === 400 ? "Server məlumatı qəbul etmədi. Sahələri yoxla." : describeError(error) });
      setBusy(false);
    }
  }

  return (
    <div className="acct-sections">
      <Link href="/admin/mehsullar" className="acct-back"><ChevronIcon /> Məhsullar</Link>
      <SectionHead title="Yeni məhsul" level={1} lede="Əsas məlumatı saxla. Marka, şəkillər, filtrlər və PC məlumatı yaradandan sonra açılır." />
      {notice && <p className={`acct-note acct-note--${notice.tone}`} role="alert">{notice.text}</p>}
      <BasicForm draft={draft} errors={errors} busy={busy} onChange={setDraft} onSubmit={submit} submitLabel="Məhsulu yarat" />
    </div>
  );
}

/** /admin/mehsullar/[id]: three independently saved cards, each guarded by the product version. */
export function EditProduct() {
  const { id } = useParams<{ id: string }>();
  const created = useSearchParams().get("yaradildi") === "1";
  const [product, setProduct] = useState<{ kind: "loading" } | { kind: "ready"; data: AdminProduct } | { kind: "error"; message: string }>({ kind: "loading" });
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<Notice>(created ? { tone: "done", text: "Məhsul yaradıldı. İndi marka, şəkil və filtrləri əlavə edə bilərsən." } : null);
  const [busy, setBusy] = useState(false);

  /** Reads the latest product; resetBasic also replaces the basic form with it. */
  const load = useCallback(async (resetBasic: boolean) => {
    try {
      const data = await adminFetch<AdminProduct>(`/api/admin/catalog/products/${encodeURIComponent(id)}`);
      setProduct({ kind: "ready", data });
      if (resetBasic) setDraft(toDraft(data));
      return data;
    } catch (error) {
      setProduct({ kind: "error", message: error instanceof ApiRequestError && error.detail.status === 404 ? "Məhsul tapılmadı." : describeError(error) });
      return null;
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(true);
  }, [load]);

  const back = <Link href="/admin/mehsullar" className="acct-back"><ChevronIcon /> Məhsullar</Link>;
  if (product.kind === "loading") return <div className="acct-sections">{back}<ListSkeleton rows={2} height={200} /></div>;
  if (product.kind === "error") return <div className="acct-sections">{back}<LoadError message={product.message} onRetry={() => load(true)} /></div>;
  const current = product.data;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found = validate(draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setNotice(null);
    const sentVersion = current.version;
    try {
      await adminFetch(`/api/admin/catalog/products/${current.id}`, { method: "PUT", body: payload(draft, sentVersion) });
      await load(true);
      setNotice({ tone: "done", text: "Əsas məlumat yadda saxlanıldı." });
    } catch (error) {
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      if (status === 409) {
        // The backend answers 409 for both a stale version and a taken SKU; the fresh version tells them apart.
        const latest = await load(false);
        if (latest && latest.version !== sentVersion) {
          setDraft(toDraft(latest));
          setNotice({ tone: "stop", text: "Məhsulu bu arada başqası dəyişib. Son məlumat yükləndi, dəyişikliyini yenidən et." });
        } else {
          setErrors({ sku: "Bu SKU artıq başqa məhsulda istifadə olunur." });
        }
      } else {
        setNotice({ tone: "stop", text: status === 400 ? "Server məlumatı qəbul etmədi. Sahələri yoxla." : describeError(error) });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="acct-sections">
      {back}
      <SectionHead
        title={current.name}
        level={1}
        lede={`SKU ${current.sku} · versiya ${current.version}`}
        action={(
          <span className="repair-pills">
            <StatusPill tone={current.published ? "done" : "stop"}>{current.published ? "Dərc olunub" : "Qaralama"}</StatusPill>
            {current.published && <Link href={`/mehsullar/${current.id}`} className="text-link" target="_blank">Saytda bax</Link>}
          </span>
        )}
      />
      {notice && <p className={`acct-note acct-note--${notice.tone}`} role="status">{notice.text}</p>}

      <BasicForm draft={draft} errors={errors} busy={busy} onChange={setDraft} onSubmit={submit} submitLabel="Əsas məlumatı saxla" />
      <ProductContent key={`content-${current.id}`} product={current} onSaved={() => load(false)} />
      {current.category === "component" && <PcSpecCard key={`spec-${current.id}`} product={current} onSaved={() => load(false)} />}
    </div>
  );
}

function BasicForm({ draft, errors, busy, onChange, onSubmit, submitLabel }: {
  draft: Draft; errors: Errors; busy: boolean; submitLabel: string;
  onChange: (draft: Draft) => void; onSubmit: (event: FormEvent) => void;
}) {
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => onChange({ ...draft, [key]: value });
  return (
    <form className="acct-card admin-form" onSubmit={onSubmit} noValidate aria-labelledby="basic-title">
      <h2 id="basic-title" className="acct-card__title">Əsas məlumat</h2>
      <div className="acct-form__row">
        <Field label="Ad" value={draft.name} error={errors.name} maxLength={160} onChange={(event) => set("name", event.target.value)} />
        <Field label="SKU" hint="Anbar kodu. Böyük hərflə saxlanır." value={draft.sku} error={errors.sku} maxLength={64}
          onChange={(event) => set("sku", event.target.value)} />
      </div>
      <div className="admin-form__row3">
        <label className="field">
          <span className="field__label">Kateqoriya</span>
          <select className="admin-select" value={draft.category} onChange={(event) => set("category", event.target.value as ProductCategory)}>
            {categoryOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <Field label="Qiymət, ₼" inputMode="decimal" value={draft.price} error={errors.price} maxLength={12}
          onChange={(event) => set("price", event.target.value)} />
        <Field label="Stok, ədəd" inputMode="numeric" value={draft.stock} error={errors.stock} maxLength={9}
          onChange={(event) => set("stock", event.target.value)} />
      </div>
      <label className="field">
        <span className="field__label">Təsvir</span>
        <textarea className="admin-textarea" rows={5} maxLength={4000} value={draft.description}
          onChange={(event) => set("description", event.target.value)} />
        <span className="field__hint">{draft.description.length} / 4000</span>
      </label>
      <label className="admin-check">
        <input type="checkbox" checked={draft.published} onChange={(event) => set("published", event.target.checked)} />
        <span>
          <strong>Saytda dərc et</strong>
          <span>Dərc olunmayan məhsulu müştərilər görmür və sifariş edə bilmir.</span>
        </span>
      </label>
      <div className="admin-form__actions">
        <button type="submit" className="button button--navy" disabled={busy}>{busy ? "Saxlanılır…" : submitLabel}</button>
      </div>
    </form>
  );
}
