"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { isHttpsUrl, type AdminProductPage } from "@/lib/admin-catalog";
import { adminFetch } from "@/lib/admin";
import type { PcBenchmark, PcCheck, PcPart, PcPartKind, PcPartPage, Product } from "@/lib/api/types";
import { ApiRequestError, apiFetch, describeError } from "@/lib/api/client";
import { formatBakuDate } from "@/lib/format";
import { explainIssue, specChips, stepLabel, steps } from "@/lib/pc-builder/steps";
import { TrashIcon } from "../icons";
import { ListSkeleton, LoadError, SectionHead, StatusPill } from "../account/area/shared";

type Data = { components: Product[]; parts: PcPart[] };
type Load = { kind: "loading" } | { kind: "ready"; data: Data } | { kind: "error"; message: string };

async function loadAll(): Promise<Data> {
  const components: Product[] = [];
  for (let page = 1; page <= 20; page++) {
    const result = await adminFetch<AdminProductPage>(`/api/admin/catalog/products?category=component&pageSize=100&page=${page}`);
    components.push(...result.items);
    if (!result.hasMore) break;
  }
  const parts: PcPart[] = [];
  for (let page = 1; page <= 40; page++) {
    const result = await apiFetch<PcPartPage>(`/api/pc-builds/parts?page=${page}`);
    parts.push(...result.items);
    if (!result.hasMore) break;
  }
  return { components, parts };
}

export function AdminPcBuilds() {
  const [state, setState] = useState<Load>({ kind: "loading" });

  const load = useCallback(async () => {
    try {
      setState({ kind: "ready", data: await loadAll() });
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
      <SectionHead title="PC yığımı" level={1} lede="Hissələrin texniki məlumatı və ölçülmüş FPS nəticələri." />
      {state.kind === "loading" && <ListSkeleton rows={3} height={120} />}
      {state.kind === "error" && <LoadError message={state.message} onRetry={load} />}
      {state.kind === "ready" && (
        <>
          <Benchmarks parts={state.data.parts} />
          <PartsOverview data={state.data} />
        </>
      )}
    </div>
  );
}

/** Which components the builder can offer, and what is missing for the rest. */
function PartsOverview({ data }: { data: Data }) {
  const specs = new Map(data.parts.map((part) => [part.id, part]));
  const rows = data.components.map((product) => ({ product, part: specs.get(product.id) }));
  const ready = rows.filter((row) => row.part).length;
  return (
    <section className="acct-card admin-table-wrap" aria-labelledby="parts-title">
      <div className="admin-table__head">
        <h2 id="parts-title" className="acct-card__title">Hissələr</h2>
        <p className="acct-card__meta">{data.components.length} ehtiyat hissəsindən {ready}-i PC yığımında görünür.</p>
      </div>
      {rows.length === 0 ? <p className="admin-table__empty">Hələ ehtiyat hissəsi yoxdur.</p> : (
        <table className="admin-table">
          <thead><tr><th scope="col">Hissə</th><th scope="col">Növ</th><th scope="col">Göstəricilər</th><th scope="col">PC yığımında</th></tr></thead>
          <tbody>
            {rows.map(({ product, part }) => (
              <tr key={product.id}>
                <th scope="row" className="admin-table__wrap">
                  <Link href={`/admin/mehsullar/${product.id}#pc-spec`} className="admin-table__link">{product.name}</Link>
                  <span className="admin-table__sub">{product.sku}</span>
                </th>
                <td>{part?.specification ? stepLabel(part.specification.kind) : <span className="admin-muted">—</span>}</td>
                <td>{part ? specChips(part).join(" · ") || "—" : <span className="admin-muted">—</span>}</td>
                <td>
                  {part ? <StatusPill tone="done">Görünür</StatusPill>
                    : product.published ? <StatusPill tone="wait">Texniki məlumat yoxdur</StatusPill>
                      : <StatusPill tone="stop">Dərc olunmayıb</StatusPill>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/**
 * Benchmarks belong to an exact build: the eight parts and their stored
 * specifications. Pick the parts, check them, then add or remove results.
 */
function Benchmarks({ parts }: { parts: PcPart[] }) {
  const [ids, setIds] = useState<Partial<Record<PcPartKind, string>>>({});
  const [check, setCheck] = useState<{ kind: "idle" } | { kind: "busy" } | { kind: "ready"; data: PcCheck } | { kind: "error"; message: string }>({ kind: "idle" });
  const [notice, setNotice] = useState<{ tone: "done" | "stop"; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const byKind = useMemo(() => {
    const groups = new Map<PcPartKind, PcPart[]>();
    for (const part of parts) {
      const kind = part.specification?.kind;
      if (kind) groups.set(kind, [...(groups.get(kind) ?? []), part]);
    }
    return groups;
  }, [parts]);
  const bySku = useMemo(() => new Map(parts.map((part) => [part.sku, part])), [parts]);
  const chosen = steps.map((step) => ids[step.kind]).filter((id): id is string => Boolean(id));
  const complete = chosen.length === steps.length;

  /** silent keeps the current result on screen while it refreshes, so the add form keeps its values. */
  async function runCheck(selection: string[], silent = false) {
    if (!silent) setCheck({ kind: "busy" });
    try {
      setCheck({ kind: "ready", data: await apiFetch<PcCheck>("/api/pc-builds/check", { method: "POST", body: JSON.stringify({ productIds: selection }) }) });
    } catch (error) {
      setCheck({ kind: "error", message: error instanceof ApiRequestError && error.detail.status === 404 ? "Seçilmiş hissələrdən biri artıq dərc olunmayıb." : describeError(error) });
    }
  }

  function choose(kind: PcPartKind, id: string) {
    setIds({ ...ids, [kind]: id || undefined });
    setCheck({ kind: "idle" });
    setNotice(null);
  }

  async function remove(benchmark: PcBenchmark) {
    setNotice(null);
    try {
      await adminFetch(`/api/admin/pc-builds/benchmarks/${benchmark.id}`, { method: "DELETE" });
      setNotice({ tone: "done", text: `“${benchmark.title}” nəticəsi silindi.` });
    } catch (error) {
      setNotice({ tone: "stop", text: error instanceof ApiRequestError && error.detail.status === 404 ? "Bu nəticə artıq silinib." : describeError(error) });
    }
    setConfirmDelete(null);
    await runCheck(chosen, true);
  }

  const blocking = check.kind === "ready" ? check.data.issues.filter((issue) => issue.code !== "out-of-stock") : [];

  return (
    <section className="acct-card admin-form" aria-labelledby="bench-title">
      <h2 id="bench-title" className="acct-card__title">Benchmarklar</h2>
      <p className="acct-card__meta">Səkkiz hissəni seç və yoxla. Nəticə yalnız bu dəqiq yığıma bağlanır; hissənin texniki məlumatı dəyişsə, köhnə nəticə gizlənir.</p>
      <div className="admin-form__grid">
        {steps.map((step) => (
          <label key={step.kind} className="field">
            <span className="field__label">{step.label}</span>
            <select className="admin-select" value={ids[step.kind] ?? ""} onChange={(event) => choose(step.kind, event.target.value)}>
              <option value="">{(byKind.get(step.kind) ?? []).length === 0 ? "Hissə yoxdur" : "Seç"}</option>
              {(byKind.get(step.kind) ?? []).map((part) => <option key={part.id} value={part.id}>{part.name}</option>)}
            </select>
          </label>
        ))}
      </div>
      <div className="admin-form__actions">
        <button type="button" className="button button--navy" disabled={!complete || check.kind === "busy"} onClick={() => runCheck(chosen)}>
          {check.kind === "busy" ? "Yoxlanılır…" : "Yığımı yoxla"}
        </button>
        {!complete && <span className="field__hint">{steps.length - chosen.length} hissə seçilməyib.</span>}
      </div>

      {notice && <p className={`acct-note acct-note--${notice.tone}`} role="status">{notice.text}</p>}
      {check.kind === "error" && <p className="acct-note acct-note--stop" role="alert">{check.message}</p>}
      {check.kind === "ready" && blocking.length > 0 && (
        <div className="acct-note acct-note--stop" role="alert">
          <p>Bu yığım uyğun deyil, ona benchmark əlavə etmək olmur:</p>
          <ul>{blocking.map((issue, index) => <li key={index}>{explainIssue(issue, bySku).text}</li>)}</ul>
        </div>
      )}
      {check.kind === "ready" && blocking.length === 0 && (
        <>
          {check.data.issues.length > 0 && <p className="field__hint">Bəzi hissələr stokda yoxdur. Benchmark əlavə etmək olar, amma müştəri bu yığımı sifariş edə bilməz.</p>}
          {check.data.benchmarks.length === 0 ? <p className="admin-empty">Bu yığım üçün hələ nəticə yoxdur.</p> : (
            <ul className="admin-bench">
              {check.data.benchmarks.map((benchmark) => (
                <li key={benchmark.id}>
                  <strong>{benchmark.title}</strong>
                  <span>{benchmark.resolution} · {benchmark.preset} · <b>{benchmark.averageFps} FPS</b></span>
                  <span className="admin-muted">{formatBakuDate(benchmark.recordedUtc)} · <a href={benchmark.sourceUrl} className="text-link" target="_blank" rel="noopener noreferrer">mənbə</a></span>
                  {confirmDelete === benchmark.id ? (
                    <span className="admin-bench__confirm">
                      <button type="button" className="button admin-danger admin-small" onClick={() => remove(benchmark)}>Bəli, sil</button>
                      <button type="button" className="button button--ghost acct-cancel admin-small" onClick={() => setConfirmDelete(null)} autoFocus>İmtina</button>
                    </span>
                  ) : (
                    <button type="button" className="admin-icon-button" aria-label={`${benchmark.title} nəticəsini sil`} onClick={() => setConfirmDelete(benchmark.id)}><TrashIcon /></button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <NewBenchmark productIds={chosen} onAdded={(title) => { setNotice({ tone: "done", text: `“${title}” nəticəsi əlavə olundu.` }); void runCheck(chosen, true); }} />
        </>
      )}
    </section>
  );
}

function NewBenchmark({ productIds, onAdded }: { productIds: string[]; onAdded: (title: string) => void }) {
  const [draft, setDraft] = useState({ title: "", resolution: "1920×1080", preset: "", fps: "", source: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof draft>) => setDraft({ ...draft, ...patch });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const fps = Number(draft.fps);
    const problem = !draft.title.trim() ? "Oyunun və ya testin adını yaz."
      : !draft.resolution.trim() ? "Ekran ölçüsünü yaz."
        : !draft.preset.trim() ? "Qrafika ayarını yaz."
          : !/^\d+$/.test(draft.fps) || fps < 1 || fps > 5000 ? "Orta FPS 1 ilə 5000 arasında tam ədəd olmalıdır."
            : !isHttpsUrl(draft.source) ? "Mənbə https:// ilə başlayan tam URL olmalıdır." : null;
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      await adminFetch("/api/admin/pc-builds/benchmarks", {
        method: "POST",
        body: JSON.stringify({ productIds, title: draft.title.trim(), resolution: draft.resolution.trim(), preset: draft.preset.trim(), averageFps: fps, sourceUrl: draft.source.trim() }),
      });
      onAdded(draft.title.trim());
      setDraft({ ...draft, title: "", fps: "", source: "" });
    } catch (failure) {
      const status = failure instanceof ApiRequestError ? failure.detail.status : null;
      setError(status === 409 ? "Yığım bu arada uyğunsuz olub. Yenidən yoxla." : status === 400 ? "Server məlumatı qəbul etmədi. Sahələri yoxla." : describeError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="admin-group" onSubmit={submit} noValidate>
      <h3 className="admin-group__title">Ölçülmüş nəticə əlavə et</h3>
      <div className="admin-form__grid">
        <label className="field"><span className="field__label">Oyun və ya test</span>
          <input className="admin-input" maxLength={120} placeholder="Cyberpunk 2077" value={draft.title} onChange={(event) => set({ title: event.target.value })} /></label>
        <label className="field"><span className="field__label">Ekran ölçüsü</span>
          <input className="admin-input" maxLength={32} value={draft.resolution} onChange={(event) => set({ resolution: event.target.value })} /></label>
        <label className="field"><span className="field__label">Qrafika ayarı</span>
          <input className="admin-input" maxLength={120} placeholder="Ultra, RT off" value={draft.preset} onChange={(event) => set({ preset: event.target.value })} /></label>
        <label className="field"><span className="field__label">Orta FPS</span>
          <input className="admin-input" inputMode="numeric" maxLength={4} value={draft.fps} onChange={(event) => set({ fps: event.target.value })} /></label>
      </div>
      <label className="field"><span className="field__label">Mənbə</span>
        <input className="admin-input" maxLength={2048} placeholder="https://…" value={draft.source} onChange={(event) => set({ source: event.target.value })} />
        <span className="field__hint">Ölçmənin video və ya yazısı. Müştəriyə nəticə ilə birlikdə göstərilir.</span></label>
      {error && <p className="acct-note acct-note--stop" role="alert">{error}</p>}
      <div className="admin-form__actions">
        <button type="submit" className="button button--navy" disabled={busy}>{busy ? "Əlavə olunur…" : "Nəticəni əlavə et"}</button>
      </div>
    </form>
  );
}
