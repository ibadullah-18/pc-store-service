"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { amountText, parseAmount } from "@/lib/admin-catalog";
import { bakuInputFromNow, fromBakuInput, scheduleState, toBakuInput, type Promotion } from "@/lib/admin-marketing";
import { adminFetch } from "@/lib/admin";
import { ApiRequestError, describeError } from "@/lib/api/client";
import { formatBakuDateTime, formatPrice } from "@/lib/format";
import { Field } from "../account/field";
import { PlusIcon } from "../icons";
import { ListSkeleton, LoadError, SectionHead, StatusPill } from "../account/area/shared";

type Load = { kind: "loading" } | { kind: "ready"; data: Promotion[] } | { kind: "error"; message: string };
type Notice = { tone: "done" | "stop"; text: string } | null;
type Draft = {
  id: string | null; version: number | null; uses: number;
  title: string; automatic: boolean; code: string; percent: string; minimum: string; maxUses: string;
  starts: string; ends: string; enabled: boolean;
};
type Errors = Partial<Record<"title" | "code" | "percent" | "minimum" | "maxUses" | "starts" | "ends", string>>;

const newDraft = (): Draft => ({
  id: null, version: null, uses: 0, title: "", automatic: false, code: "", percent: "10", minimum: "0", maxUses: "",
  starts: bakuInputFromNow(), ends: bakuInputFromNow(30), enabled: true,
});

const toDraft = (item: Promotion): Draft => ({
  id: item.id, version: item.version, uses: item.uses, title: item.title, automatic: item.code === null, code: item.code ?? "",
  percent: String(item.percent), minimum: item.minimumSubtotalMinor ? amountText(item.minimumSubtotalMinor) : "0",
  maxUses: item.maxUses?.toString() ?? "", starts: toBakuInput(item.startsUtc), ends: toBakuInput(item.endsUtc), enabled: item.enabled,
});

function validate(draft: Draft): Errors {
  const errors: Errors = {};
  if (!draft.title.trim()) errors.title = "Kampaniyanın adını yaz.";
  if (!draft.automatic && !/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(draft.code.trim())) {
    errors.code = "Latın hərfləri, rəqəmlər, tire və alt xətt; 32 simvola qədər.";
  }
  const percent = Number(draft.percent);
  if (!/^\d{1,3}$/.test(draft.percent) || percent < 1 || percent > 100) errors.percent = "1 ilə 100 arasında tam ədəd.";
  if (draft.minimum.trim() !== "0" && draft.minimum.trim() !== "" && parseAmount(draft.minimum) === null) errors.minimum = "Məbləği manatla yaz, məsələn 500.";
  if (draft.maxUses.trim()) {
    const max = Number(draft.maxUses);
    if (!/^\d{1,7}$/.test(draft.maxUses.trim()) || max < 1 || max > 1_000_000) errors.maxUses = "1 ilə 1 000 000 arasında tam ədəd və ya boş.";
    else if (max < draft.uses) errors.maxUses = `Artıq ${draft.uses} dəfə istifadə olunub; limit bundan az ola bilməz.`;
  }
  const starts = fromBakuInput(draft.starts);
  const ends = fromBakuInput(draft.ends);
  if (!starts) errors.starts = "Başlama vaxtını seç.";
  if (!ends) errors.ends = "Bitmə vaxtını seç.";
  else if (starts && new Date(ends) <= new Date(starts)) errors.ends = "Bitmə vaxtı başlamadan sonra olmalıdır.";
  return errors;
}

export function AdminCampaigns() {
  const [state, setState] = useState<Load>({ kind: "loading" });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await adminFetch<Promotion[]>("/api/admin/promotions");
      setState({ kind: "ready", data });
      return data;
    } catch (error) {
      setState({ kind: "error", message: describeError(error) });
      return null;
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  function open(next: Draft) {
    setDraft(next);
    setErrors({});
    setNotice(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const found = validate(draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setNotice(null);
    const body = JSON.stringify({
      title: draft.title.trim(),
      code: draft.automatic ? null : draft.code.trim(),
      percent: Number(draft.percent),
      minimumSubtotalMinor: parseAmount(draft.minimum) ?? 0,
      maxUses: draft.maxUses.trim() ? Number(draft.maxUses) : null,
      startsUtc: fromBakuInput(draft.starts),
      endsUtc: fromBakuInput(draft.ends),
      enabled: draft.enabled,
      ...(draft.version ? { version: draft.version } : {}),
    });
    try {
      if (draft.id) await adminFetch(`/api/admin/promotions/${draft.id}`, { method: "PUT", body });
      else await adminFetch("/api/admin/promotions", { method: "POST", body });
      setNotice({ tone: "done", text: draft.id ? "Kampaniya yadda saxlanıldı." : `“${draft.title.trim()}” kampaniyası yaradıldı.` });
      setDraft(null);
      await load();
    } catch (error) {
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      if (status === 409) {
        // 409 means a stale version, a limit below the uses so far, or a promo code already taken.
        const latest = await load();
        const fresh = draft.id ? latest?.find((item) => item.id === draft.id) : null;
        if (fresh && fresh.version !== draft.version) {
          setDraft(toDraft(fresh));
          setNotice({ tone: "stop", text: "Kampaniyanı bu arada başqası dəyişib və ya istifadə olunub. Son məlumat yükləndi, yoxlayıb yenidən saxla." });
        } else if (fresh && draft.maxUses && Number(draft.maxUses) < fresh.uses) {
          setDraft({ ...draft, uses: fresh.uses });
          setErrors({ maxUses: `Artıq ${fresh.uses} dəfə istifadə olunub; limit bundan az ola bilməz.` });
        } else {
          setErrors({ code: "Bu promo kod artıq başqa kampaniyada var." });
        }
      } else {
        setNotice({ tone: "stop", text: status === 400 ? "Server məlumatı qəbul etmədi. Sahələri yoxla." : describeError(error) });
      }
    } finally {
      setBusy(false);
    }
  }

  const items = state.kind === "ready" ? state.data : [];
  const set = (patch: Partial<Draft>) => draft && setDraft({ ...draft, ...patch });

  return (
    <div className="acct-sections">
      <SectionHead
        title="Kampaniyalar"
        level={1}
        lede="Promo kod müştəri yazanda, avtomatik endirim isə şərtə uyğun hər səbətdə tətbiq olunur."
        action={!draft && <button type="button" className="button button--navy" onClick={() => open(newDraft())}><PlusIcon /> Yeni kampaniya</button>}
      />
      {notice && <p className={`acct-note acct-note--${notice.tone}`} role="status">{notice.text}</p>}

      {draft && (
        <form className="acct-card admin-form" onSubmit={submit} noValidate aria-labelledby="campaign-form">
          <h2 id="campaign-form" className="acct-card__title">{draft.id ? `“${draft.title || "Kampaniya"}”` : "Yeni kampaniya"}</h2>
          <Field label="Ad" hint="Səbətdə və sifarişdə endirimin yanında görünür." placeholder="Yeni il endirimi" value={draft.title}
            error={errors.title} maxLength={120} autoFocus onChange={(event) => set({ title: event.target.value })} />

          <fieldset className="choice">
            <legend className="field__label">Növü</legend>
            <div className="choice__options">
              <label className="choice__option">
                <input type="radio" name="campaign-kind" checked={!draft.automatic} onChange={() => set({ automatic: false })} />
                <span>Promo kod</span>
              </label>
              <label className="choice__option">
                <input type="radio" name="campaign-kind" checked={draft.automatic} onChange={() => set({ automatic: true })} />
                <span>Avtomatik</span>
              </label>
            </div>
          </fieldset>
          {draft.automatic && (
            <p className="field__hint">Eyni anda bir neçə avtomatik endirim uyğun gələrsə, faizi ən böyük olan tətbiq olunur.</p>
          )}

          <div className="admin-form__grid">
            {!draft.automatic && (
              <Field label="Promo kod" hint="Böyük hərflə saxlanır." placeholder="YENIIL25" value={draft.code} error={errors.code} maxLength={32}
                onChange={(event) => set({ code: event.target.value })} />
            )}
            <Field label="Endirim, %" inputMode="numeric" value={draft.percent} error={errors.percent} maxLength={3}
              onChange={(event) => set({ percent: event.target.value })} />
            <Field label="Minimum səbət, ₼" hint="0 yaz: məbləğdən asılı olmasın." inputMode="decimal" value={draft.minimum}
              error={errors.minimum} maxLength={12} onChange={(event) => set({ minimum: event.target.value })} />
            <Field label="İstifadə limiti" hint={draft.uses ? `İndiyədək ${draft.uses} dəfə. Boş: limitsiz.` : "Boş burax: limitsiz."}
              inputMode="numeric" value={draft.maxUses} error={errors.maxUses} maxLength={7}
              onChange={(event) => set({ maxUses: event.target.value })} />
          </div>

          <div className="acct-form__row">
            <Field label="Başlayır (Bakı vaxtı)" type="datetime-local" value={draft.starts} error={errors.starts}
              onChange={(event) => set({ starts: event.target.value })} />
            <Field label="Bitir (Bakı vaxtı)" type="datetime-local" value={draft.ends} error={errors.ends}
              onChange={(event) => set({ ends: event.target.value })} />
          </div>

          <label className="admin-check">
            <input type="checkbox" checked={draft.enabled} onChange={(event) => set({ enabled: event.target.checked })} />
            <span><strong>Aktiv</strong><span>Söndürülmüş kampaniya tarixindən asılı olmayaraq tətbiq olunmur və onun bannerləri gizlənir.</span></span>
          </label>

          <div className="admin-form__actions">
            <button type="submit" className="button button--navy" disabled={busy}>{busy ? "Saxlanılır…" : draft.id ? "Saxla" : "Kampaniyanı yarat"}</button>
            <button type="button" className="button button--ghost acct-cancel" onClick={() => setDraft(null)}>İmtina</button>
          </div>
        </form>
      )}

      {state.kind === "loading" && <ListSkeleton rows={3} height={56} />}
      {state.kind === "error" && <LoadError message={state.message} onRetry={load} />}
      {state.kind === "ready" && (items.length === 0 ? (
        <div className="acct-card acct-empty"><p>Hələ kampaniya yoxdur. İlk promo kodu və ya avtomatik endirimi yarat.</p></div>
      ) : (
        <div className="acct-card admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Kampaniya</th><th scope="col" className="num">Endirim</th><th scope="col">Şərt</th>
                <th scope="col">İstifadə</th><th scope="col">Dövr</th><th scope="col">Vəziyyət</th>
                <th scope="col"><span className="visually-hidden">Əməliyyatlar</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const exhausted = item.maxUses !== null && item.uses >= item.maxUses;
                const schedule = scheduleState(item, exhausted);
                return (
                  <tr key={item.id}>
                    <th scope="row" className="admin-table__wrap">
                      {item.title}
                      <span className="admin-table__sub">{item.code ? <>Kod: <code>{item.code}</code></> : "Avtomatik"}</span>
                    </th>
                    <td className="num"><strong>{item.percent}%</strong></td>
                    <td>{item.minimumSubtotalMinor > 0 ? `${formatPrice(item.minimumSubtotalMinor)}-dan` : "Hər səbət"}</td>
                    <td>{item.uses}{item.maxUses !== null ? ` / ${item.maxUses}` : ""}</td>
                    <td className="admin-table__wrap admin-table__period">
                      {formatBakuDateTime(item.startsUtc)}<span className="admin-table__sub">{formatBakuDateTime(item.endsUtc)}-dək</span>
                    </td>
                    <td><StatusPill tone={schedule.tone}>{schedule.label}</StatusPill></td>
                    <td className="admin-table__actions">
                      <button type="button" className="button button--ghost acct-cancel admin-small" disabled={busy}
                        onClick={() => { open(toDraft(item)); window.scrollTo({ top: 0 }); }}>Dəyiş</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
