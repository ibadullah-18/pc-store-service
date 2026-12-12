"use client";

import { useEffect, useState } from "react";
import { formFactors, specFields, type AdminProduct, type SpecField } from "@/lib/admin-catalog";
import { adminFetch } from "@/lib/admin";
import type { PcPart, PcPartKind, PcPartPage, PcPartSpec } from "@/lib/api/types";
import { ApiRequestError, apiFetch, describeError } from "@/lib/api/client";
import { stepLabel, steps } from "@/lib/pc-builder/steps";

type Draft = {
  kind: PcPartKind | "";
  socket: string; memoryStandard: string; formFactor: string;
  powerWatts: string; lengthMm: string; maxGpuLengthMm: string;
  supportedFormFactors: string[]; supportedCpuProductIds: string[];
};

const labels: Record<SpecField, { label: string; hint?: string; placeholder?: string }> = {
  socket: { label: "Soket", placeholder: "AM5, LGA1700" },
  memoryStandard: { label: "RAM standartı", placeholder: "DDR5" },
  formFactor: { label: "Ana plata ölçüsü", placeholder: "ATX" },
  powerWatts: { label: "Güc, W", hint: "CPU və GPU üçün istehlak, qida bloku üçün nominal güc." },
  lengthMm: { label: "Uzunluq, mm" },
  maxGpuLengthMm: { label: "Maksimal videokart uzunluğu, mm" },
  supportedFormFactors: { label: "Sığan ana plata ölçüləri" },
  supportedCpuProductIds: { label: "Dəstəklənən prosessorlar", hint: "Yalnız işarələnən CPU-lar bu ana plata ilə uyğun sayılır." },
};

const toDraft = (spec: PcPartSpec | null | undefined): Draft => ({
  kind: spec?.kind ?? "",
  socket: spec?.socket ?? "", memoryStandard: spec?.memoryStandard ?? "", formFactor: spec?.formFactor ?? "",
  powerWatts: spec?.powerWatts?.toString() ?? "", lengthMm: spec?.lengthMm?.toString() ?? "",
  maxGpuLengthMm: spec?.maxGpuLengthMm?.toString() ?? "",
  supportedFormFactors: spec?.supportedFormFactors ?? [], supportedCpuProductIds: spec?.supportedCpuProductIds ?? [],
});

const limits: Partial<Record<SpecField, number>> = { powerWatts: 4000, lengthMm: 1000, maxGpuLengthMm: 1000 };

/** Published CPUs that already carry a specification: the only ones a build can use. */
async function loadCpus(): Promise<PcPart[]> {
  const all: PcPart[] = [];
  for (let page = 1; page <= 20; page++) {
    const result = await apiFetch<PcPartPage>(`/api/pc-builds/parts?kind=cpu&page=${page}`);
    all.push(...result.items);
    if (!result.hasMore) break;
  }
  return all;
}

/** Technical data the PC builder checks compatibility with; components only. */
export function PcSpecCard({ product, onSaved }: { product: AdminProduct; onSaved: () => Promise<unknown> }) {
  const [draft, setDraft] = useState<Draft>(toDraft(product.pcSpec));
  const [cpus, setCpus] = useState<PcPart[] | null>(null);
  const [notice, setNotice] = useState<{ tone: "done" | "stop"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fields = draft.kind ? specFields[draft.kind] : [];
  const needsCpus = draft.kind === "motherboard";

  useEffect(() => {
    if (!needsCpus || cpus) return;
    let cancelled = false;
    loadCpus().then((list) => { if (!cancelled) setCpus(list); }).catch(() => { if (!cancelled) setCpus([]); });
    return () => { cancelled = true; };
  }, [needsCpus, cpus]);

  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const toggle = (key: "supportedFormFactors" | "supportedCpuProductIds", value: string) =>
    set({ [key]: draft[key].includes(value) ? draft[key].filter((item) => item !== value) : [...draft[key], value] });

  function problem(): string | null {
    if (!draft.kind) return "Hissənin növünü seç.";
    for (const { field, required } of fields) {
      const value = draft[field];
      const empty = Array.isArray(value) ? value.length === 0 : !value.trim();
      if (required && empty) return `${labels[field].label} vacibdir.`;
      const max = limits[field];
      if (max && !empty && !(/^\d+$/.test(value as string) && Number(value) >= 1 && Number(value) <= max)) {
        return `${labels[field].label} 1 ilə ${max} arasında tam ədəd olmalıdır.`;
      }
    }
    return null;
  }

  async function save() {
    const found = problem();
    if (found) { setNotice({ tone: "stop", text: found }); return; }
    const uses = new Set(fields.map((item) => item.field));
    const text = (field: "socket" | "memoryStandard" | "formFactor") => (uses.has(field) && draft[field].trim() ? draft[field].trim() : null);
    const number = (field: "powerWatts" | "lengthMm" | "maxGpuLengthMm") => (uses.has(field) && draft[field] ? Number(draft[field]) : null);
    setBusy(true);
    setNotice(null);
    try {
      await adminFetch(`/api/admin/catalog/products/${product.id}/pc-spec`, {
        method: "PUT",
        body: JSON.stringify({
          kind: draft.kind,
          socket: text("socket"), memoryStandard: text("memoryStandard"), formFactor: text("formFactor"),
          powerWatts: number("powerWatts"), lengthMm: number("lengthMm"), maxGpuLengthMm: number("maxGpuLengthMm"),
          supportedFormFactors: uses.has("supportedFormFactors") ? draft.supportedFormFactors : null,
          supportedCpuProductIds: uses.has("supportedCpuProductIds") ? draft.supportedCpuProductIds : null,
        }),
      });
      await onSaved();
      setNotice({ tone: "done", text: "PC texniki məlumatı yadda saxlanıldı. Bu hissə ilə əvvəl qeydə alınmış benchmarklar artıq göstərilməyəcək." });
    } catch (error) {
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      setNotice({ tone: "stop", text: status === 400 ? "Server məlumatı qəbul etmədi. Vacib sahələri və rəqəmləri yoxla." : describeError(error) });
    } finally {
      setBusy(false);
    }
  }

  const unknownCpus = cpus ? draft.supportedCpuProductIds.filter((id) => !cpus.some((cpu) => cpu.id === id)) : [];

  return (
    <section id="pc-spec" className="acct-card admin-form" aria-labelledby="pc-spec-title">
      <h2 id="pc-spec-title" className="acct-card__title">PC yığımı üçün texniki məlumat</h2>
      <p className="acct-card__meta">
        {product.pcSpec ? `Saxlanılıb: ${stepLabel(product.pcSpec.kind)}.` : "Hələ daxil edilməyib: hissə PC yığımında görünmür."}
        {!product.published && " Məhsul dərc olunmayınca PC yığımında görünməyəcək."}
      </p>

      <label className="field admin-form__narrow">
        <span className="field__label">Hissənin növü</span>
        <select className="admin-select" value={draft.kind} onChange={(event) => set({ kind: event.target.value as PcPartKind })}>
          <option value="" disabled>Seç</option>
          {steps.map((step) => <option key={step.kind} value={step.kind}>{step.label}</option>)}
        </select>
      </label>

      {draft.kind === "storage" && <p className="field__hint">Yaddaş üçün əlavə məlumat tələb olunmur.</p>}

      <div className="admin-form__grid">
        {fields.filter(({ field }) => !["supportedFormFactors", "supportedCpuProductIds"].includes(field)).map(({ field, required }) => (
          <label key={field} className="field">
            <span className="field__label">{labels[field].label}{required ? "" : " (istəyə bağlı)"}</span>
            <input className="admin-input" value={draft[field] as string} placeholder={labels[field].placeholder}
              inputMode={limits[field] ? "numeric" : undefined} maxLength={limits[field] ? 4 : 40}
              onChange={(event) => set({ [field]: event.target.value })} />
            {labels[field].hint && <span className="field__hint">{labels[field].hint}</span>}
          </label>
        ))}
      </div>

      {fields.some((item) => item.field === "supportedFormFactors") && (
        <fieldset className="admin-group">
          <legend className="admin-group__title">{labels.supportedFormFactors.label}</legend>
          <div className="admin-chips">
            {formFactors.map((value) => (
              <label key={value} className="admin-chip">
                <input type="checkbox" checked={draft.supportedFormFactors.includes(value)} onChange={() => toggle("supportedFormFactors", value)} />
                <span>{value}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {needsCpus && (
        <fieldset className="admin-group">
          <legend className="admin-group__title">{labels.supportedCpuProductIds.label}</legend>
          <p className="field__hint">{labels.supportedCpuProductIds.hint}</p>
          {cpus === null ? <div className="skeleton" style={{ height: 80 }} /> : cpus.length === 0 ? (
            <p className="field__hint">Texniki məlumatı olan dərc edilmiş prosessor yoxdur.</p>
          ) : (
            <div className="admin-checklist">
              {cpus.map((cpu) => (
                <label key={cpu.id} className="admin-check admin-check--compact">
                  <input type="checkbox" checked={draft.supportedCpuProductIds.includes(cpu.id)} onChange={() => toggle("supportedCpuProductIds", cpu.id)} />
                  <span><strong>{cpu.name}</strong><span>{cpu.specification?.socket ?? "Soket yoxdur"}</span></span>
                </label>
              ))}
            </div>
          )}
          {unknownCpus.length > 0 && (
            <p className="field__hint">Siyahıda olmayan {unknownCpus.length} prosessor də seçilib (dərc olunmayıb və ya silinib). Saxlayanda onlar qalır.</p>
          )}
        </fieldset>
      )}

      {notice && <p className={`acct-note acct-note--${notice.tone}`} role="status">{notice.text}</p>}
      <div className="admin-form__actions">
        <button type="button" className="button button--navy" onClick={save} disabled={busy}>{busy ? "Saxlanılır…" : "Texniki məlumatı saxla"}</button>
      </div>
    </section>
  );
}
