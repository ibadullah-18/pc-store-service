"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { deviceSpecs, deviceTitle, orderNumber, repairStatus, type DeviceDetails, type RepairMessage } from "@/lib/account-data";
import { adminFetch, repairActions, type AdminRepairSummary } from "@/lib/admin";
import { ApiRequestError, describeError } from "@/lib/api/client";
import { formatBakuDateTime, whatsAppLink } from "@/lib/format";
import { ChevronIcon, WhatsAppIcon } from "../icons";
import { ListSkeleton, LoadError, SectionHead, StatusPill } from "../account/area/shared";

type AdminRepairDetail = AdminRepairSummary & {
  deviceId: string | null;
  problem: string;
  device: DeviceDetails;
  customerName: string | null;
  customerPhone: string | null;
  messages: RepairMessage[];
  aiSummary: string | null;
  handedOffUtc: string | null;
  whatsAppDraft: string;
};

type Load<T> = { kind: "loading" } | { kind: "ready"; data: T } | { kind: "error"; message: string };

const filters: { value: AdminRepairSummary["status"] | "open" | null; label: string }[] = [
  { value: "open", label: "Açıq" },
  { value: "submitted", label: "Göndərildi" },
  { value: "in-review", label: "Baxılır" },
  { value: "in-progress", label: "Təmirdədir" },
  { value: "resolved", label: "Hazırdır" },
  { value: "cancelled", label: "Ləğv edildi" },
  { value: null, label: "Hamısı" },
];

export function AdminRepairList() {
  const [state, setState] = useState<Load<AdminRepairSummary[]>>({ kind: "loading" });
  const [filter, setFilter] = useState<(typeof filters)[number]["value"]>("open");

  const load = useCallback(async () => {
    try {
      setState({ kind: "ready", data: await adminFetch<AdminRepairSummary[]>("/api/admin/repairs") });
    } catch (error) {
      setState({ kind: "error", message: describeError(error) });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const rows = state.kind === "ready"
    ? state.data.filter((repair) => filter === null
      || (filter === "open" ? repair.status !== "resolved" && repair.status !== "cancelled" : repair.status === filter))
    : [];

  return (
    <div className="acct-sections">
      <SectionHead title="Servis" level={1} lede="Müraciət növbəsi: ən yeni yuxarıda. Son 50 müraciət göstərilir." />
      <div className="admin-filters" role="group" aria-label="Status">
        {filters.map((item) => (
          <button key={item.label} type="button" aria-pressed={filter === item.value} onClick={() => setFilter(item.value)}>{item.label}</button>
        ))}
      </div>

      {state.kind === "loading" && <ListSkeleton rows={4} height={56} />}
      {state.kind === "error" && <LoadError message={state.message} onRetry={load} />}
      {state.kind === "ready" && (rows.length === 0 ? (
        <div className="acct-card acct-empty"><p>Bu filtrdə müraciət yoxdur.</p></div>
      ) : (
        <div className="acct-card admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th scope="col">Müraciət</th><th scope="col">Göndərilib</th><th scope="col">Status</th><th scope="col">Son dəyişiklik</th></tr>
            </thead>
            <tbody>
              {rows.map((repair) => (
                <tr key={repair.id}>
                  <th scope="row"><Link href={`/admin/servis/${repair.id}`} className="admin-table__link">#{orderNumber(repair.id)}</Link></th>
                  <td>{formatBakuDateTime(repair.createdUtc)}</td>
                  <td><StatusPill tone={repairStatus[repair.status].tone}>{repairStatus[repair.status].label}</StatusPill></td>
                  <td>{formatBakuDateTime(repair.updatedUtc)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

export function AdminRepairView() {
  const { id } = useParams<{ id: string }>();
  const [state, setState] = useState<Load<AdminRepairDetail>>({ kind: "loading" });
  const [notice, setNotice] = useState<{ tone: "done" | "stop"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setState({ kind: "ready", data: await adminFetch<AdminRepairDetail>(`/api/admin/repairs/${encodeURIComponent(id)}`) });
    } catch (error) {
      setState({ kind: "error", message: error instanceof ApiRequestError && error.detail.status === 404 ? "Müraciət tapılmadı." : describeError(error) });
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const back = <Link href="/admin/servis" className="acct-back"><ChevronIcon /> Servis</Link>;
  if (state.kind === "loading") return <div className="acct-sections">{back}<ListSkeleton rows={2} height={180} /></div>;
  if (state.kind === "error") return <div className="acct-sections">{back}<LoadError message={state.message} onRetry={load} /></div>;

  const repair = state.data;
  const status = repairStatus[repair.status];
  const actions = repairActions[repair.status];
  const specs = deviceSpecs(repair.device);
  const text = message ?? repair.whatsAppDraft;
  const whatsapp = whatsAppLink(repair.customerPhone, text.trim() || undefined);

  async function changeStatus(target: AdminRepairSummary["status"]) {
    setBusy(true);
    setNotice(null);
    try {
      await adminFetch(`/api/admin/repairs/${repair.id}/status`, { method: "PUT", body: JSON.stringify({ status: target }) });
      setNotice({ tone: "done", text: `Status dəyişdi: ${repairStatus[target].label}.` });
    } catch (error) {
      setNotice({
        tone: "stop",
        text: error instanceof ApiRequestError && error.detail.status === 409
          ? "Müraciət bu arada dəyişib və ya bu addım artıq mümkün deyil. Son vəziyyət göstərilir." : describeError(error),
      });
    } finally {
      setConfirmCancel(false);
      setBusy(false);
      await load();
    }
  }

  return (
    <div className="acct-sections">
      {back}
      <SectionHead
        title={`Müraciət #${orderNumber(repair.id)}`}
        level={1}
        lede={`${formatBakuDateTime(repair.createdUtc)} göndərilib`}
        action={(
          <span className="repair-pills">
            {repair.handedOffUtc && <StatusPill tone="live">Ustaya ötürülüb</StatusPill>}
            <StatusPill tone={status.tone}>{status.label}</StatusPill>
          </span>
        )}
      />
      {notice && <p className={`acct-note acct-note--${notice.tone}`} role="status">{notice.text}</p>}

      <div className="acct-split">
        <div className="acct-stack">
          <section className="acct-card" aria-labelledby="admin-repair-problem">
            <h2 id="admin-repair-problem" className="acct-card__title">Problem</h2>
            <p className="acct-card__text repair-problem">{repair.problem}</p>
          </section>

          <section className="acct-card" aria-labelledby="admin-repair-summary">
            <h2 id="admin-repair-summary" className="acct-card__title">AI xülasəsi</h2>
            {repair.aiSummary ? (
              <p className="acct-card__text repair-problem">{repair.aiSummary}</p>
            ) : (
              <p className="acct-card__meta">
                {repair.handedOffUtc
                  ? "Xülasə yoxdur: müştəri AI-a razılıq verməyib, söhbət boş idi və ya AI cavab vermədi."
                  : "Müştəri müraciəti ustaya ötürəndə xülasə hazırlanır."}
              </p>
            )}
          </section>

          <section className="acct-card chat" aria-labelledby="admin-repair-chat">
            <h2 id="admin-repair-chat" className="acct-card__title">Yazışma</h2>
            {repair.messages.length === 0 ? (
              <p className="acct-card__meta">Müştəri köməkçi ilə yazışmayıb.</p>
            ) : (
              <div className="chat__log">
                {repair.messages.map((entry, index) => (
                  <div key={`${entry.createdUtc}-${index}`} className={`chat__msg chat__msg--${entry.role}`}>
                    <span className="chat__who">{entry.role === "user" ? "Müştəri" : "AI köməkçi"}</span>
                    <p>{entry.text}</p>
                    <time dateTime={entry.createdUtc}>{formatBakuDateTime(entry.createdUtc)}</time>
                  </div>
                ))}
              </div>
            )}
            {repair.handedOffUtc && (
              <p className="chat__event">Müştəri {formatBakuDateTime(repair.handedOffUtc)} müraciəti ustaya ötürdü.</p>
            )}
          </section>
        </div>

        <div className="acct-stack">
          <section className="acct-card" aria-labelledby="admin-repair-actions">
            <h2 id="admin-repair-actions" className="acct-card__title">Status</h2>
            {actions.length === 0 ? (
              <p className="acct-card__meta">Bu statusdan sonra addım yoxdur.</p>
            ) : confirmCancel ? (
              <div className="admin-confirm" role="group" aria-label="Ləğvi təsdiqlə">
                <span>Müraciət ləğv olunacaq. Bu addım geri alınmır.</span>
                <button type="button" className="button admin-danger" onClick={() => changeStatus("cancelled")} disabled={busy}>Bəli, ləğv et</button>
                <button type="button" className="button button--ghost acct-cancel" onClick={() => setConfirmCancel(false)} disabled={busy} autoFocus>İmtina</button>
              </div>
            ) : (
              <div className="admin-actions">
                {actions.map((action) => action.target === "cancelled" ? (
                  <button key={action.target} type="button" className="button button--ghost acct-cancel" disabled={busy} onClick={() => setConfirmCancel(true)}>{action.label}</button>
                ) : (
                  <button key={action.target} type="button" className="button button--navy" disabled={busy} onClick={() => changeStatus(action.target)}>{action.label}</button>
                ))}
              </div>
            )}
          </section>

          <section className="acct-card" aria-labelledby="admin-repair-customer">
            <h2 id="admin-repair-customer" className="acct-card__title">Müştəri</h2>
            <p className="acct-card__text"><strong>{repair.customerName ?? "Hesab silinib"}</strong></p>
            {repair.customerPhone ? (
              <p><a href={`tel:${repair.customerPhone}`} className="text-link">{repair.customerPhone}</a></p>
            ) : <p className="acct-card__meta">Telefon nömrəsi yoxdur.</p>}
          </section>

          <section className="acct-card" aria-labelledby="admin-repair-whatsapp">
            <h2 id="admin-repair-whatsapp" className="acct-card__title">WhatsApp mesajı</h2>
            <label htmlFor="whatsapp-text" className="visually-hidden">WhatsApp mesajının mətni</label>
            <textarea id="whatsapp-text" className="admin-textarea" rows={5} maxLength={1000} value={text}
              onChange={(event) => setMessage(event.target.value)} />
            {whatsapp ? (
              <a href={whatsapp} className="button button--whatsapp button--block" target="_blank" rel="noopener noreferrer">
                <WhatsAppIcon /> WhatsApp-da aç
              </a>
            ) : <p className="acct-card__meta">Müştərinin nömrəsi olmadığı üçün WhatsApp-ı açmaq olmur.</p>}
            <p className="acct-card__meta">Mətni dəyiş, düymə söhbəti hazır mətnlə açır. Göndərməyi WhatsApp-da özün edirsən.</p>
          </section>

          <section className="acct-card" aria-labelledby="admin-repair-device">
            <h2 id="admin-repair-device" className="acct-card__title">Cihaz</h2>
            <p className="acct-card__text"><strong>{deviceTitle(repair.device)}</strong> · {repair.device.type === "laptop" ? "Noutbuk" : "Masaüstü"}</p>
            {specs.length > 0 && (
              <dl className="acct-specs">
                {specs.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
              </dl>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
