"use client";

import Link from "next/link";
import {
  isActiveOrder,
  orderNumber,
  orderStatus,
  repairStatus,
  type CustomerDevice,
  type OrderSummary,
  type RepairSummary,
  type SavedAddress,
} from "@/lib/account-data";
import { formatBakuDate, formatPrice } from "@/lib/format";
import { ChevronIcon } from "../../icons";
import { useProfile } from "./account-shell";
import { ListSkeleton, LoadError, StatusPill, useResource, type Resource } from "./shared";

const count = <T,>(resource: Resource<T[]>, keep: (item: T) => boolean = () => true) =>
  resource.kind === "ready" ? resource.data.filter(keep).length : null;

export function AccountOverview() {
  const profile = useProfile();
  const [orders, reloadOrders] = useResource<OrderSummary[]>("/api/orders");
  const [repairs, reloadRepairs] = useResource<RepairSummary[]>("/api/repairs");
  const [addresses] = useResource<SavedAddress[]>("/api/accounts/addresses");
  const [devices] = useResource<CustomerDevice[]>("/api/accounts/devices");

  const tiles = [
    { href: "/hesab/sifarisler", label: "Yolda olan sifariş", value: count(orders, (order) => isActiveOrder(order.status)) },
    { href: "/hesab/servis", label: "Açıq servis müraciəti", value: count(repairs, (repair) => repair.status !== "resolved" && repair.status !== "cancelled") },
    { href: "/hesab/komputerler", label: "Saxlanmış kompüter", value: count(devices) },
    { href: "/hesab/unvanlar", label: "Çatdırılma ünvanı", value: count(addresses) },
  ];

  return (
    <div className="acct-sections">
      <ul className="acct-tiles" aria-label="Qısa xülasə">
        {tiles.map((tile) => (
          <li key={tile.label}>
            <Link href={tile.href} className="acct-tile">
              <span className="acct-tile__value counter-type">{tile.value ?? "–"}</span>
              <span className="acct-tile__label">{tile.label}</span>
            </Link>
          </li>
        ))}
      </ul>

      <section className="acct-card" aria-labelledby="recent-orders">
        <div className="acct-card__head">
          <h2 id="recent-orders" className="acct-card__title">Son sifarişlər</h2>
          {orders.kind === "ready" && orders.data.length > 0 && (
            <Link href="/hesab/sifarisler" className="text-link">Hamısı</Link>
          )}
        </div>
        {orders.kind === "loading" && <ListSkeleton rows={2} height={64} />}
        {orders.kind === "error" && <LoadError message={orders.message} onRetry={reloadOrders} />}
        {orders.kind === "ready" && (orders.data.length === 0 ? (
          <div className="acct-empty">
            <p>Hələ sifarişin yoxdur. Bəyəndiyin məhsulu səbətə at, ödənişi təhvildə nağd edirsən.</p>
            <Link href="/mehsullar" className="button button--navy">Məhsullara bax</Link>
          </div>
        ) : (
          <ul className="acct-rows">
            {orders.data.slice(0, 3).map((order) => (
              <li key={order.id}>
                <Link href={`/hesab/sifarisler/${order.id}`} className="acct-row">
                  <span className="acct-row__main">
                    <strong>Sifariş #{orderNumber(order.id)}</strong>
                    <span>{formatBakuDate(order.createdUtc)}</span>
                  </span>
                  <StatusPill tone={orderStatus[order.status].tone}>{orderStatus[order.status].label}</StatusPill>
                  <span className="price acct-row__price">{formatPrice(order.totalMinor)}</span>
                  <ChevronIcon className="acct-row__chevron" />
                </Link>
              </li>
            ))}
          </ul>
        ))}
      </section>

      <section className="acct-card" aria-labelledby="repairs">
        <div className="acct-card__head">
          <h2 id="repairs" className="acct-card__title">Servis müraciətləri</h2>
          {repairs.kind === "ready" && repairs.data.length > 0 && (
            <Link href="/hesab/servis" className="text-link">Hamısı</Link>
          )}
        </div>
        {repairs.kind === "loading" && <ListSkeleton rows={1} height={64} />}
        {repairs.kind === "error" && <LoadError message={repairs.message} onRetry={reloadRepairs} />}
        {repairs.kind === "ready" && (repairs.data.length === 0 ? (
          <div className="acct-empty">
            <p>Servis müraciətin yoxdur. Kompüterində problem varsa, <Link href="/servis/yeni" className="text-link">təmirə müraciət et</Link>. Kompüterini <Link href="/hesab/komputerler" className="text-link">Kompüterlərim</Link> bölməsində saxlasan, məlumatı yenidən yazmayacaqsan.</p>
          </div>
        ) : (
          <ul className="acct-rows">
            {repairs.data.slice(0, 3).map((repair) => (
              <li key={repair.id}>
                <Link href={`/hesab/servis/${repair.id}`} className="acct-row">
                  <span className="acct-row__main">
                    <strong>Müraciət #{orderNumber(repair.id)}</strong>
                    <span>{formatBakuDate(repair.createdUtc)} göndərilib</span>
                  </span>
                  <StatusPill tone={repairStatus[repair.status].tone}>{repairStatus[repair.status].label}</StatusPill>
                  <ChevronIcon className="acct-row__chevron" />
                </Link>
              </li>
            ))}
          </ul>
        ))}
      </section>

      <section className="acct-card" aria-labelledby="profile">
        <div className="acct-card__head">
          <h2 id="profile" className="acct-card__title">Profil</h2>
        </div>
        {profile ? (
          <dl className="acct-facts">
            <div><dt>Ad və soyad</dt><dd>{profile.firstName} {profile.lastName}</dd></div>
            <div><dt>E-poçt</dt><dd>{profile.email}</dd></div>
            <div><dt>Mobil nömrə</dt><dd>{profile.phoneNumber ?? "Yazılmayıb"}</dd></div>
            <div><dt>Cins</dt><dd>{profile.gender}</dd></div>
            <div><dt>Yaş</dt><dd>{profile.age}</dd></div>
          </dl>
        ) : (
          <ListSkeleton rows={1} height={88} />
        )}
      </section>
    </div>
  );
}
