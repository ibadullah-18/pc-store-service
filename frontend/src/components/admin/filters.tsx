"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { SLUG_PATTERN, slugify } from "@/lib/admin-catalog";
import { adminFetch } from "@/lib/admin";
import type { CatalogFilter } from "@/lib/api/types";
import { describeError } from "@/lib/api/client";
import { Field } from "../account/field";
import { PlusIcon } from "../icons";
import { ListSkeleton, LoadError, SectionHead, StatusPill } from "../account/area/shared";

type Load = { kind: "loading" } | { kind: "ready"; data: CatalogFilter[] } | { kind: "error"; message: string };
type Notice = { tone: "done" | "stop"; text: string } | null;
type Draft = { key: string; name: string; values: string; enabled: boolean; isNew: boolean; keyTouched: boolean };

/** One value per line; commas also split, so a pasted list works. Duplicates drop case-insensitively. */
function parseValues(text: string) {
  const seen = new Set<string>();
  return text.split(/[\n,]/).map((value) => value.trim()).filter((value) => {
    if (!value || seen.has(value.toUpperCase())) return false;
    seen.add(value.toUpperCase());
    return true;
  });
}

export function AdminFilters() {
  const [state, setState] = useState<Load>({ kind: "loading" });
  const [notice, setNotice] = useState<Notice>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setState({ kind: "ready", data: await adminFetch<CatalogFilter[]>("/api/admin/catalog/filters") });
    } catch (failure) {
      setState({ kind: "error", message: describeError(failure) });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const filters = state.kind === "ready" ? state.data : [];

  async function put(filter: { key: string; name: string; values: string[]; enabled: boolean }, text: string) {
    setBusy(true);
    setNotice(null);
    try {
      await adminFetch(`/api/admin/catalog/filters/${filter.key}`, {
        method: "PUT", body: JSON.stringify({ name: filter.name, values: filter.values, enabled: filter.enabled }),
      });
      setDraft(null);
      setNotice({ tone: "done", text });
      await load();
    } catch (failure) {
      setNotice({ tone: "stop", text: describeError(failure) });
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const key = draft.isNew && !draft.keyTouched ? slugify(draft.name) : draft.key;
    const values = parseValues(draft.values);
    let problem: string | null = null;
    if (!draft.name.trim()) problem = "Filtrin adını yaz.";
    else if (!SLUG_PATTERN.test(key) || key.length > 60) problem = "Açar kiçik latın hərfləri, rəqəmlər və tək tiredən ibarət olmalıdır.";
    else if (draft.isNew && filters.some((filter) => filter.key === key)) problem = "Bu açarla filtr artıq var. Onu siyahıda dəyiş.";
    else if (values.length === 0) problem = "Ən azı bir dəyər yaz.";
    else if (values.length > 100) problem = "Ən çox 100 dəyər ola bilər.";
    else if (values.some((value) => value.length > 100)) problem = "Hər dəyər 100 simvoldan qısa olmalıdır.";
    setError(problem);
    if (problem) return;
    await put({ key, name: draft.name.trim(), values, enabled: draft.enabled }, draft.isNew ? `“${draft.name.trim()}” filtri yaradıldı.` : "Filtr yadda saxlanıldı.");
  }

  const startNew = () => { setError(null); setDraft({ key: "", name: "", values: "", enabled: true, isNew: true, keyTouched: false }); };
  const startEdit = (filter: CatalogFilter) => {
    setError(null);
    setDraft({ key: filter.key, name: filter.name, values: filter.values.join("\n"), enabled: filter.enabled, isNew: false, keyTouched: true });
  };

  return (
    <div className="acct-sections">
      <SectionHead
        title="Filtrlər"
        level={1}
        lede="Saytdakı məhsul filtrləri. Məhsula dəyəri məhsulun redaktə səhifəsində seçirsən."
        action={!draft?.isNew && <button type="button" className="button button--navy" onClick={startNew}><PlusIcon /> Yeni filtr</button>}
      />
      {notice && <p className={`acct-note acct-note--${notice.tone}`} role="status">{notice.text}</p>}

      {draft && (
        <form className="acct-card admin-form" onSubmit={submit} noValidate aria-labelledby="filter-form">
          <h2 id="filter-form" className="acct-card__title">{draft.isNew ? "Yeni filtr" : `“${draft.name || draft.key}” filtri`}</h2>
          <div className="acct-form__row">
            <Field label="Ad" placeholder="RAM həcmi" value={draft.name} maxLength={100} autoFocus
              onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            <Field label="Açar" hint={draft.isNew ? "Ünvanda istifadə olunur, sonra dəyişmir." : "Açar dəyişdirilmir."}
              value={draft.isNew && !draft.keyTouched ? slugify(draft.name) : draft.key} maxLength={60} disabled={!draft.isNew}
              onChange={(event) => setDraft({ ...draft, key: event.target.value, keyTouched: true })} />
          </div>
          <label className="field">
            <span className="field__label">Dəyərlər</span>
            <textarea className="admin-textarea" rows={6} value={draft.values} placeholder={"8 GB\n16 GB\n32 GB"}
              onChange={(event) => setDraft({ ...draft, values: event.target.value })} />
            <span className="field__hint">Hər sətirdə bir dəyər. Silinən dəyər onu seçmiş məhsullarda qalır, amma filtrdə görünmür.</span>
          </label>
          <label className="admin-check">
            <input type="checkbox" checked={draft.enabled} onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })} />
            <span><strong>Aktiv</strong><span>Deaktiv filtr saytda görünmür və məhsula seçilə bilmir.</span></span>
          </label>
          {error && <p className="acct-note acct-note--stop" role="alert">{error}</p>}
          <div className="admin-form__actions">
            <button type="submit" className="button button--navy" disabled={busy}>{busy ? "Saxlanılır…" : "Saxla"}</button>
            <button type="button" className="button button--ghost acct-cancel" onClick={() => setDraft(null)}>İmtina</button>
          </div>
        </form>
      )}

      {state.kind === "loading" && <ListSkeleton rows={3} height={90} />}
      {state.kind === "error" && <LoadError message={state.message} onRetry={load} />}
      {state.kind === "ready" && (filters.length === 0 ? (
        <div className="acct-card acct-empty"><p>Hələ filtr yoxdur. Məsələn “RAM həcmi” və ya “Soket” filtri yarat.</p></div>
      ) : (
        <ul className="admin-cards">
          {filters.map((filter) => (
            <li key={filter.key} className="acct-card admin-filter">
              <div className="admin-card__head">
                <h2 className="acct-card__title">{filter.name}</h2>
                <StatusPill tone={filter.enabled ? "done" : "stop"}>{filter.enabled ? "Aktiv" : "Deaktiv"}</StatusPill>
              </div>
              <p className="acct-card__meta"><code>{filter.key}</code> · {filter.values.length} dəyər</p>
              <ul className="admin-values">{filter.values.map((value) => <li key={value}>{value}</li>)}</ul>
              <div className="admin-actions">
                <button type="button" className="button button--ghost acct-cancel admin-small" disabled={busy} onClick={() => startEdit(filter)}>Dəyiş</button>
                <button type="button" className="button button--ghost acct-cancel admin-small" disabled={busy}
                  onClick={() => put({ ...filter, enabled: !filter.enabled }, filter.enabled ? `“${filter.name}” deaktiv edildi.` : `“${filter.name}” aktiv edildi.`)}>
                  {filter.enabled ? "Deaktiv et" : "Aktiv et"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
