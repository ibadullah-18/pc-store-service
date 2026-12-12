"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { orderNumber, orderStatus, paymentStatus } from "@/lib/account-data";
import { adminFetch, orderActions, type AdminOrderDetail, type AdminOrderSummary } from "@/lib/admin";
import { ApiRequestError, describeError } from "@/lib/api/client";
import { formatBakuDate, formatBakuDateTime, formatPrice } from "@/lib/format";
import { ChevronIcon } from "../icons";
import { ListSkeleton, LoadError, SectionHead, StatusPill } from "../account/area/shared";
import { can, useAdminAccess } from "./admin-shell";

const PAGE_SIZE = 50;
const filters: { value: AdminOrderSummary["status"] | null; label: string }[] = [
  { value: null, label: "Hamısı" },
  { value: "pending", label: "Təsdiq gözləyir" },
  { value: "confirmed", label: "Təsdiqləndi" },
  { value: "shipped", label: "Yoldadır" },
  { value: "delivered", label: "Təhvil verildi" },
  { value: "cancelled", label: "Ləğv edildi" },
  { value: "expired", label: "Rezerv bitdi" },
];

/** An order that closed before payment owes nothing, so "pending" would mislead there. */
const closed = (order: AdminOrderSummary) => order.status === "cancelled" || order.status === "expired";
const paymentLabel = (order: AdminOrderSummary) =>
  order.paymentStatus === "received" ? "Nağd alındı"
    : order.paymentStatus === "not-required" ? "Tələb olunmur"
      : closed(order) ? "Gözlənilmir" : "Gözlənilir";

type Load<T> = { kind: "loading" } | { kind: "ready"; data: T } | { kind: "error"; message: string };

export function AdminOrderList() {
  const [status, setStatus] = useState<AdminOrderSummary["status"] | null>(null);
  const [page, setPage] = useState(1);
  const [state, setState] = useState<Load<AdminOrderSummary[]>>({ kind: "loading" });

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (status) query.set("status", status);
    try {
      setState({ kind: "ready", data: await adminFetch<AdminOrderSummary[]>(`/api/admin/orders?${query}`) });
    } catch (error) {
      setState({ kind: "error", message: describeError(error) });
    }
  }, [status, page]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <div className="acct-sections">
      <SectionHead title="Sifarişlər" level={1} lede="Statusa görə süz, sifarişi açıb təsdiqlə, göndər və nağd ödənişi qəbul et." />
      <div className="admin-filters" role="group" aria-label="Status">
        {filters.map((filter) => (
          <button key={filter.label} type="button" aria-pressed={status === filter.value}
            onClick={() => { setStatus(filter.value); setPage(1); }}>
            {filter.label}
          </button>
        ))}
      </div>

      {state.kind === "loading" && <ListSkeleton rows={5} height={56} />}
      {state.kind === "error" && <LoadError message={state.message} onRetry={load} />}
      {state.kind === "ready" && (state.data.length === 0 ? (
        <div className="acct-card acct-empty"><p>{page > 1 ? "Bu səhifədə sifariş yoxdur." : "Bu statusda sifariş yoxdur."}</p></div>
      ) : (
        <div className="acct-card admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th scope="col">Sifariş</th><th scope="col">Tarix</th><th scope="col">Status</th><th scope="col">Ödəniş</th><th scope="col" className="num">Məbləğ</th></tr>
            </thead>
            <tbody>
              {state.data.map((order) => (
                <tr key={order.id}>
                  <th scope="row"><Link href={`/admin/sifarisler/${order.id}`} className="admin-table__link">#{orderNumber(order.id)}</Link></th>
                  <td>{formatBakuDateTime(order.createdUtc)}</td>
                  <td><StatusPill tone={orderStatus[order.status].tone}>{orderStatus[order.status].label}</StatusPill></td>
                  <td>{paymentLabel(order)}</td>
                  <td className="num price">{formatPrice(order.totalMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      {state.kind === "ready" && (page > 1 || state.data.length === PAGE_SIZE) && (
        <div className="admin-pager">
          <button type="button" className="button button--ghost acct-cancel" disabled={page === 1} onClick={() => setPage(page - 1)}>Əvvəlki</button>
          <span>Səhifə {page}</span>
          <button type="button" className="button button--ghost acct-cancel" disabled={state.data.length < PAGE_SIZE} onClick={() => setPage(page + 1)}>Növbəti</button>
        </div>
      )}
    </div>
  );
}

export function AdminOrderView() {
  const { id } = useParams<{ id: string }>();
  const access = useAdminAccess();
  const [state, setState] = useState<Load<AdminOrderDetail>>({ kind: "loading" });
  const [notice, setNotice] = useState<{ tone: "done" | "stop" | "wait"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<"cancelled" | "cash" | null>(null);

  const load = useCallback(async () => {
    try {
      setState({ kind: "ready", data: await adminFetch<AdminOrderDetail>(`/api/admin/orders/${encodeURIComponent(id)}`) });
    } catch (error) {
      setState({ kind: "error", message: error instanceof ApiRequestError && error.detail.status === 404 ? "Sifariş tapılmadı." : describeError(error) });
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const back = <Link href="/admin/sifarisler" className="acct-back"><ChevronIcon /> Sifarişlər</Link>;
  if (state.kind === "loading") return <div className="acct-sections">{back}<ListSkeleton rows={2} height={180} /></div>;
  if (state.kind === "error") return <div className="acct-sections">{back}<LoadError message={state.message} onRetry={load} /></div>;

  const order = state.data;
  const status = orderStatus[order.status];
  const actions = orderActions[order.status];
  const cashAllowed = can(access, "cash-payments");
  const cashOpen = order.paymentStatus === "pending" && (order.status === "shipped" || order.status === "delivered");
  const timeline = order.timeline.filter((entry, index, all) => index === 0 || all[index - 1].status !== entry.status);

  async function changeStatus(target: (typeof actions)[number]["target"]) {
    setBusy(true);
    setNotice(null);
    try {
      await adminFetch(`/api/admin/orders/${order.id}/status`, { method: "PUT", body: JSON.stringify({ status: target }) });
      setNotice({ tone: "done", text: `Status dəyişdi: ${orderStatus[target].label}.` });
    } catch (error) {
      const detail = error instanceof ApiRequestError ? error.detail : null;
      setNotice({
        tone: "stop",
        text: detail?.code === "reservation-expired" ? "Rezervin vaxtı bitib, sifarişi təsdiqləmək olmur. Müştəri yenidən sifariş verməlidir."
          : detail?.status === 409 ? "Sifariş bu arada dəyişib və ya bu addım artıq mümkün deyil. Son vəziyyət göstərilir."
            : describeError(error),
      });
    } finally {
      setConfirm(null);
      setBusy(false);
      await load();
    }
  }

  async function recordCash() {
    setBusy(true);
    setNotice(null);
    try {
      await adminFetch(`/api/admin/orders/${order.id}/cash`, { method: "PUT", body: JSON.stringify({ amountMinor: order.totalMinor }) });
      setNotice({ tone: "done", text: `${formatPrice(order.totalMinor)} nağd ödəniş qeydə alındı.` });
    } catch (error) {
      const code = error instanceof ApiRequestError ? error.detail.code : null;
      setNotice({
        tone: "stop",
        text: code === "amount-mismatch" ? "Sifarişin məbləği bu arada dəyişib. Yeni məbləği yoxla və yenidən qəbul et."
          : code === "order-not-ready-for-cash" ? "Nağd ödənişi yalnız göndərilmiş və ya təhvil verilmiş sifarişdə qəbul etmək olar."
            : describeError(error),
      });
    } finally {
      setConfirm(null);
      setBusy(false);
      await load();
    }
  }

  return (
    <div className="acct-sections">
      {back}
      <SectionHead
        title={`Sifariş #${orderNumber(order.id)}`}
        level={1}
        lede={`${formatBakuDateTime(order.createdUtc)} verilib`}
        action={<StatusPill tone={status.tone}>{status.label}</StatusPill>}
      />
      {notice && <p className={`acct-note acct-note--${notice.tone}`} role="status">{notice.text}</p>}

      <div className="acct-split">
        <div className="acct-stack">
          <section className="acct-card" aria-labelledby="admin-order-actions">
            <h2 id="admin-order-actions" className="acct-card__title">Əməliyyatlar</h2>
            {actions.length === 0 ? (
              <p className="acct-card__meta">Bu statusdan sonra addım yoxdur.</p>
            ) : confirm === "cancelled" ? (
              <div className="admin-confirm" role="group" aria-label="Ləğvi təsdiqlə">
                <span>Sifariş ləğv olunacaq və məhsullar stoka qaytarılacaq. Bu addım geri alınmır.</span>
                <button type="button" className="button admin-danger" onClick={() => changeStatus("cancelled")} disabled={busy}>Bəli, ləğv et</button>
                <button type="button" className="button button--ghost acct-cancel" onClick={() => setConfirm(null)} disabled={busy} autoFocus>İmtina</button>
              </div>
            ) : (
              <div className="admin-actions">
                {actions.map((action) => action.target === "cancelled" ? (
                  <button key={action.target} type="button" className="button button--ghost acct-cancel" disabled={busy} onClick={() => setConfirm("cancelled")}>{action.label}</button>
                ) : (
                  <button key={action.target} type="button" className="button button--navy" disabled={busy} onClick={() => changeStatus(action.target)}>{action.label}</button>
                ))}
              </div>
            )}
            {order.status === "pending" && order.reservationExpiresUtc && (
              <p className="acct-card__meta">Rezerv {formatBakuDateTime(order.reservationExpiresUtc)}-dək qüvvədədir. Bu vaxta qədər təsdiqlənməsə, sifariş bağlanır.</p>
            )}
          </section>

          <section className="acct-card" aria-labelledby="admin-order-items">
            <h2 id="admin-order-items" className="acct-card__title">Məhsullar</h2>
            <ul className="acct-lines">
              {order.items.map((item) => (
                <li key={item.productId} className="acct-line">
                  <span className="acct-line__name">
                    {item.name}
                    <span>SKU {item.sku} · {item.quantity} əd. × {formatPrice(item.unitPriceMinor)}</span>
                  </span>
                  <span className="price">{formatPrice(item.unitPriceMinor * item.quantity)}</span>
                </li>
              ))}
            </ul>
            <dl className="acct-sum">
              <div><dt>Məhsullar</dt><dd className="price">{formatPrice(order.subtotalMinor)}</dd></div>
              {order.discountMinor > 0 && (
                <div className="acct-sum__discount">
                  <dt>Endirim{order.promoCode ? ` (${order.promoCode})` : order.promotionTitle ? ` (${order.promotionTitle})` : ""}</dt>
                  <dd className="price">−{formatPrice(order.discountMinor)}</dd>
                </div>
              )}
              <div className="acct-sum__total"><dt>Yekun</dt><dd className="price">{formatPrice(order.totalMinor)}</dd></div>
            </dl>
          </section>
        </div>

        <div className="acct-stack">
          <section className="acct-card" aria-labelledby="admin-order-cash">
            <h2 id="admin-order-cash" className="acct-card__title">Nağd ödəniş</h2>
            <p className="acct-card__text"><strong>{closed(order) && order.paymentStatus === "pending" ? "Gözlənilmir" : paymentStatus[order.paymentStatus]}</strong></p>
            {closed(order) && order.paymentStatus === "pending" && <p className="acct-card__meta">Sifariş bağlandığı üçün ödəniş alınmayacaq.</p>}
            {order.cashReceivedUtc && <p className="acct-card__meta">Qeydə alınıb: {formatBakuDateTime(order.cashReceivedUtc)}</p>}
            {order.paymentStatus === "pending" && !closed(order) && !cashAllowed && (
              <p className="acct-card__meta">Nağd ödənişi qəbul etmək üçün “Nağd ödəniş” icazəsi lazımdır.</p>
            )}
            {order.paymentStatus === "pending" && !closed(order) && cashAllowed && !cashOpen && (
              <p className="acct-card__meta">Sifariş göndəriləndən sonra nağd ödənişi qəbul etmək olar.</p>
            )}
            {cashAllowed && cashOpen && (confirm === "cash" ? (
              <div className="admin-confirm admin-confirm--cash" role="group" aria-label="Nağd qəbulu təsdiqlə">
                <span>Kuryerdən <strong>{formatPrice(order.totalMinor)}</strong> nağd alındığını təsdiqlə. Qeyd sənin adınla saxlanacaq.</span>
                <button type="button" className="button button--signal" onClick={recordCash} disabled={busy}>Bəli, qəbul et</button>
                <button type="button" className="button button--ghost acct-cancel" onClick={() => setConfirm(null)} disabled={busy} autoFocus>İmtina</button>
              </div>
            ) : (
              <button type="button" className="button button--signal button--block" disabled={busy} onClick={() => setConfirm("cash")}>
                Nağd ödənişi qəbul et · {formatPrice(order.totalMinor)}
              </button>
            ))}
          </section>

          <section className="acct-card" aria-labelledby="admin-order-customer">
            <h2 id="admin-order-customer" className="acct-card__title">Müştəri və çatdırılma</h2>
            <p className="acct-card__text"><strong>{order.customerName ?? "Hesab silinib"}</strong></p>
            {order.customerPhone && <p><a href={`tel:${order.customerPhone}`} className="text-link">{order.customerPhone}</a></p>}
            <p className="acct-card__text">{order.address}</p>
            {order.metro && <p className="acct-card__meta">Metro: {order.metro}</p>}
            {order.note && <p className="acct-card__meta">Qeyd: {order.note}</p>}
          </section>

          <section className="acct-card" aria-labelledby="admin-order-timeline">
            <h2 id="admin-order-timeline" className="acct-card__title">Tarixçə</h2>
            <ol className="acct-timeline">
              {timeline.map((entry) => (
                <li key={`${entry.status}-${entry.changedUtc}`} data-tone={orderStatus[entry.status].tone}>
                  <strong>{orderStatus[entry.status].label}</strong>
                  <span>{formatBakuDateTime(entry.changedUtc)}</span>
                </li>
              ))}
            </ol>
            <p className="acct-card__meta">Son dəyişiklik: {formatBakuDate(order.updatedUtc)}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
