"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { orderNumber, orderStatus, paymentStatus, type OrderDetail, type OrderSummary } from "@/lib/account-data";
import type { StoreSettings } from "@/lib/api/types";
import { formatBakuDate, formatBakuDateTime, formatPrice, whatsAppLink } from "@/lib/format";
import { ChevronIcon, WhatsAppIcon } from "../../icons";
import { ListSkeleton, LoadError, SectionHead, StatusPill, useResource } from "./shared";

export function OrderList() {
  const [orders, reload] = useResource<OrderSummary[]>("/api/orders");

  return (
    <div className="acct-sections">
      <SectionHead title="Sifarişlər" lede="Hər sifarişin statusu, məbləği və ödəniş vəziyyəti." />
      {orders.kind === "loading" && <ListSkeleton rows={4} height={72} />}
      {orders.kind === "error" && <LoadError message={orders.message} onRetry={reload} />}
      {orders.kind === "ready" && (orders.data.length === 0 ? (
        <div className="acct-card acct-empty">
          <p>Hələ sifarişin yoxdur. Səbətə atdığın məhsulları bir neçə addımda sifariş edirsən, ödəniş təhvildə nağd olur.</p>
          <Link href="/mehsullar" className="button button--navy">Məhsullara bax</Link>
        </div>
      ) : (
        <ul className="acct-card acct-rows">
          {orders.data.map((order) => (
            <li key={order.id}>
              <Link href={`/hesab/sifarisler/${order.id}`} className="acct-row">
                <span className="acct-row__main">
                  <strong>Sifariş #{orderNumber(order.id)}</strong>
                  <span>{formatBakuDate(order.createdUtc)} · {paymentStatus[order.paymentStatus]}</span>
                </span>
                <StatusPill tone={orderStatus[order.status].tone}>{orderStatus[order.status].label}</StatusPill>
                <span className="price acct-row__price">{formatPrice(order.totalMinor)}</span>
                <ChevronIcon className="acct-row__chevron" />
              </Link>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}

export function OrderView() {
  const { id } = useParams<{ id: string }>();
  const [order, reload] = useResource<OrderDetail>(`/api/orders/${encodeURIComponent(id)}`);
  const [settings] = useResource<StoreSettings>("/api/store/settings");

  const back = <Link href="/hesab/sifarisler" className="acct-back"><ChevronIcon /> Sifarişlər</Link>;

  if (order.kind === "loading") {
    return <div className="acct-sections">{back}<ListSkeleton rows={3} height={140} /></div>;
  }
  if (order.kind === "error") {
    return <div className="acct-sections">{back}<LoadError message={order.message} onRetry={reload} /></div>;
  }

  const data = order.data;
  const status = orderStatus[data.status];
  const number = orderNumber(data.id);
  const whatsapp = whatsAppLink(
    settings.kind === "ready" ? settings.data.whatsAppNumber : null,
    `Salam, #${number} nömrəli sifarişim barədə yazıram.`,
  );
  // The timeline repeats a status when staff retry a step; show each change once.
  const timeline = data.timeline.filter((entry, index, all) => index === 0 || all[index - 1].status !== entry.status);

  return (
    <div className="acct-sections">
      {back}
      <SectionHead
        title={`Sifariş #${number}`}
        lede={`${formatBakuDateTime(data.createdUtc)} verilib`}
        action={<StatusPill tone={status.tone}>{status.label}</StatusPill>}
      />

      <p className={`acct-note acct-note--${status.tone}`}>{status.hint}</p>

      <div className="acct-split">
        <section className="acct-card" aria-labelledby="order-items">
          <h2 id="order-items" className="acct-card__title">Məhsullar</h2>
          <ul className="acct-lines">
            {data.items.map((item) => (
              <li key={item.productId} className="acct-line">
                <span className="acct-line__name">
                  <Link href={`/mehsullar/${item.productId}`} className="acct-line__link">{item.name}</Link>
                  <span>{item.quantity} əd. × {formatPrice(item.unitPriceMinor)}</span>
                </span>
                <span className="price">{formatPrice(item.unitPriceMinor * item.quantity)}</span>
              </li>
            ))}
          </ul>
          <dl className="acct-sum">
            <div><dt>Məhsullar</dt><dd className="price">{formatPrice(data.subtotalMinor)}</dd></div>
            {data.discountMinor > 0 && (
              <div className="acct-sum__discount">
                <dt>Endirim{data.promoCode ? ` (${data.promoCode})` : data.promotionTitle ? ` (${data.promotionTitle})` : ""}</dt>
                <dd className="price">−{formatPrice(data.discountMinor)}</dd>
              </div>
            )}
            <div className="acct-sum__total"><dt>Yekun</dt><dd className="price">{formatPrice(data.totalMinor)}</dd></div>
          </dl>
        </section>

        <div className="acct-stack">
          <section className="acct-card" aria-labelledby="order-payment">
            <h2 id="order-payment" className="acct-card__title">Ödəniş</h2>
            <p className="acct-card__text">
              <strong>{paymentStatus[data.paymentStatus]}</strong>
              {data.cashReceivedUtc && <> · {formatBakuDateTime(data.cashReceivedUtc)}</>}
            </p>
          </section>

          <section className="acct-card" aria-labelledby="order-address">
            <h2 id="order-address" className="acct-card__title">Çatdırılma</h2>
            <p className="acct-card__text">{data.address}</p>
            {data.metro && <p className="acct-card__meta">Metro: {data.metro}</p>}
            {data.note && <p className="acct-card__meta">Kuryer üçün qeyd: {data.note}</p>}
          </section>

          <section className="acct-card" aria-labelledby="order-timeline">
            <h2 id="order-timeline" className="acct-card__title">Status tarixçəsi</h2>
            <ol className="acct-timeline">
              {timeline.map((entry) => (
                <li key={`${entry.status}-${entry.changedUtc}`} data-tone={orderStatus[entry.status].tone}>
                  <strong>{orderStatus[entry.status].label}</strong>
                  <span>{formatBakuDateTime(entry.changedUtc)}</span>
                </li>
              ))}
            </ol>
          </section>

          {whatsapp && (
            <a href={whatsapp} className="button button--whatsapp button--block" target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon /> Sifariş barədə WhatsApp-da yaz
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
