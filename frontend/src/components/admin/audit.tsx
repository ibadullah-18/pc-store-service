"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { orderStatus } from "@/lib/account-data";
import { adminFetch } from "@/lib/admin";
import { describeError } from "@/lib/api/client";
import { formatBakuDateTime, formatPrice } from "@/lib/format";
import { SearchIcon } from "../icons";
import { ListSkeleton, LoadError, SectionHead, StatusPill } from "../account/area/shared";

type Change = { before: unknown; after: unknown };
type AuditEvent = {
  id: number; entity: Entity; entityId: string; action: "added" | "modified" | "deleted";
  actorId: string | null; actorEmail: string | null; subjectEmail: string | null; requestId: string | null;
  changes: Record<string, Change>; occurredUtc: string;
};
type Entity = "product" | "order" | "promotion" | "staff";
type Load = { kind: "loading" } | { kind: "ready"; items: AuditEvent[]; hasMore: boolean; more: boolean } | { kind: "error"; message: string };

const PAGE = 100;
const entities: { id: Entity | null; label: string }[] = [
  { id: null, label: "Hamısı" }, { id: "order", label: "Sifarişlər" }, { id: "product", label: "Məhsullar" },
  { id: "promotion", label: "Kampaniyalar" }, { id: "staff", label: "İşçilər" },
];
const entityNames: Record<Entity, string> = { product: "Məhsul", order: "Sifariş", promotion: "Kampaniya", staff: "İşçi icazəsi" };
const actions = { added: { label: "Yaradıldı", tone: "done" }, modified: { label: "Dəyişdi", tone: "live" }, deleted: { label: "Silindi", tone: "stop" } } as const;
const fieldNames: Record<string, string> = {
  PriceMinor: "Qiymət", Stock: "Stok", Published: "Dərc", Status: "Status", CashReceivedUtc: "Nağd alındı", CashRecordedBy: "Nağdı qeyd edən",
  Title: "Ad", Code: "Promo kod", Percent: "Endirim", MinimumSubtotalMinor: "Minimum səbət", MaxUses: "İstifadə limiti",
  Enabled: "Aktiv", StartsUtc: "Başlayır", EndsUtc: "Bitir", PermissionsJson: "İcazələr",
};
const permissionNames: Record<string, string> = {
  dashboard: "Panel", orders: "Sifarişlər", "cash-payments": "Nağd ödəniş", repairs: "Servis",
  catalog: "Kataloq", marketing: "Marketinq", "site-content": "Sayt məzmunu",
};

function show(field: string, value: unknown, event: AuditEvent): string {
  if (value === null || value === undefined || value === "") return "—";
  if (field === "CashRecordedBy" && value === event.actorId && event.actorEmail) return event.actorEmail;
  if (typeof value === "boolean") return value ? "Bəli" : "Xeyr";
  if ((field === "PriceMinor" || field === "MinimumSubtotalMinor") && typeof value === "number") return formatPrice(value);
  if (field === "Percent") return `${value}%`;
  if (field === "Status" && typeof value === "string") return orderStatus[value as keyof typeof orderStatus]?.label ?? value;
  if (field.endsWith("Utc") && typeof value === "string") return formatBakuDateTime(value);
  if (field === "PermissionsJson" && typeof value === "string") {
    try {
      return (JSON.parse(value) as string[]).map((item) => permissionNames[item] ?? item).join(", ");
    } catch {
      return value;
    }
  }
  return String(value);
}

function target(event: AuditEvent) {
  const short = event.entityId.length > 12 ? `#${event.entityId.slice(-6).toUpperCase()}` : event.entityId;
  if (event.entity === "product") return <Link className="text-link" href={`/admin/mehsullar/${event.entityId}`}>{short}</Link>;
  if (event.entity === "order") return <Link className="text-link" href={`/admin/sifarisler/${event.entityId}`}>{short}</Link>;
  if (event.subjectEmail) return <span title={event.entityId}>{event.subjectEmail}</span>;
  return <span title={event.entityId}>{short}</span>;
}

/** Administrator-only, newest first, 100 at a time. Covers prices, stock, order status, cash, promotions and staff access. */
export function AdminAudit() {
  const [entity, setEntity] = useState<Entity | null>(null);
  const [entityId, setEntityId] = useState("");
  const [query, setQuery] = useState("");
  const [state, setState] = useState<Load>({ kind: "loading" });

  const fetchPage = useCallback(async (beforeId?: number) => {
    const params = new URLSearchParams();
    if (entity) params.set("entity", entity);
    if (query) params.set("entityId", query);
    if (beforeId) params.set("beforeId", String(beforeId));
    return adminFetch<AuditEvent[]>(`/api/admin/audit${params.size ? `?${params}` : ""}`);
  }, [entity, query]);

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const items = await fetchPage();
      setState({ kind: "ready", items, hasMore: items.length === PAGE, more: false });
    } catch (error) {
      setState({ kind: "error", message: describeError(error) });
    }
  }, [fetchPage]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function older() {
    if (state.kind !== "ready") return;
    setState({ ...state, more: true });
    try {
      const next = await fetchPage(state.items[state.items.length - 1].id);
      setState({ kind: "ready", items: [...state.items, ...next], hasMore: next.length === PAGE, more: false });
    } catch (error) {
      setState({ kind: "error", message: describeError(error) });
    }
  }

  function search(event: FormEvent) {
    event.preventDefault();
    setQuery(entityId.trim().slice(0, 100));
  }

  return (
    <div className="acct-sections">
      <SectionHead title="Audit" level={1}
        lede="Qiymət, stok, sifariş statusu, nağd ödəniş, kampaniya və işçi icazəsi dəyişiklikləri: kim, nə vaxt, nədən nəyə." />

      <div className="admin-toolbar">
        <div className="admin-filters" role="group" aria-label="Bölmə">
          {entities.map((item) => (
            <button key={item.label} type="button" aria-pressed={entity === item.id} onClick={() => setEntity(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <form role="search" className="admin-search" onSubmit={search}>
          <label>
            <SearchIcon />
            <span className="visually-hidden">Qeydin tam ID-si ilə axtar, Enter bas</span>
            <input type="search" placeholder="Tam ID, sonra Enter" value={entityId} maxLength={100}
              onChange={(event) => { setEntityId(event.target.value); if (!event.target.value) setQuery(""); }} />
          </label>
        </form>
      </div>

      {state.kind === "loading" && <ListSkeleton rows={4} height={88} />}
      {state.kind === "error" && <LoadError message={state.message} onRetry={load} />}
      {state.kind === "ready" && (state.items.length === 0 ? (
        <div className="acct-card acct-empty"><p>{query || entity ? "Bu seçimə uyğun qeyd yoxdur." : "Hələ heç bir dəyişiklik qeydə alınmayıb."}</p></div>
      ) : (
        <>
          <ol className="admin-audit">
            {state.items.map((event) => {
              const action = actions[event.action] ?? { label: event.action, tone: "stop" as const };
              return (
                <li key={event.id} className="acct-card admin-audit__item">
                  <div className="admin-audit__head">
                    <StatusPill tone={action.tone}>{action.label}</StatusPill>
                    <strong>{entityNames[event.entity] ?? event.entity} {target(event)}</strong>
                    <time dateTime={event.occurredUtc} className="admin-audit__time">{formatBakuDateTime(event.occurredUtc)}</time>
                  </div>
                  <table className="admin-audit__changes">
                    <colgroup><col className="admin-audit__col-field" /><col /><col /></colgroup>
                    <thead className="visually-hidden"><tr><th scope="col">Sahə</th><th scope="col">Əvvəl</th><th scope="col">Sonra</th></tr></thead>
                    <tbody>
                      {Object.entries(event.changes).map(([field, change]) => (
                        <tr key={field}>
                          <th scope="row">{fieldNames[field] ?? field}</th>
                          {event.action !== "added" && <td className="admin-audit__before">{show(field, change.before, event)}</td>}
                          <td colSpan={event.action === "added" ? 2 : 1}>
                            {event.action !== "added" && <span aria-hidden="true" className="admin-audit__arrow">→ </span>}
                            {show(field, change.after, event)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="acct-card__meta admin-audit__meta">
                    {event.actorEmail ?? (event.actorId ? `Hesab ${event.actorId.slice(0, 8)}…` : "Sistem")}
                    {event.requestId && <> · Sorğu <code>{event.requestId}</code></>}
                  </p>
                </li>
              );
            })}
          </ol>
          {state.hasMore && (
            <button type="button" className="button button--ghost acct-cancel admin-more" disabled={state.more} onClick={older}>
              {state.more ? "Yüklənir…" : "Daha köhnə qeydlər"}
            </button>
          )}
        </>
      ))}
    </div>
  );
}
