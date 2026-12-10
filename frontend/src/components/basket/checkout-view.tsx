"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { metroStations, orderNumber, type OrderDetail, type SavedAddress } from "@/lib/account-data";
import { ApiRequestError, apiFetch, describeError } from "@/lib/api/client";
import type { Basket } from "@/lib/api/types";
import { BASKET_EVENT, quoteBasket, storePromo, storedPromo, type BasketQuote } from "@/lib/basket";
import { formatPrice } from "@/lib/format";
import { PinIcon, PlusIcon } from "../icons";
import { Field, TextAreaField } from "../account/field";
import { LineThumb, PriceSummary, useBasketProducts } from "./basket-parts";

type Payload = {
  requestId: string;
  version: number;
  promoCode: string | null;
  savedAddressId?: string;
  address?: string;
  metro?: string | null;
  note: string | null;
};

/**
 * The order request is kept in this tab until the server answers for sure.
 * Sending the same requestId and body again returns the order the first try
 * created instead of a second one, so a dropped connection is safe to retry.
 */
const PENDING_KEY = "fps-store:checkout-pending";
const readPending = (): Payload | null => {
  try { return JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "null"); } catch { return null; }
};
const writePending = (payload: Payload | null) =>
  payload ? sessionStorage.setItem(PENDING_KEY, JSON.stringify(payload)) : sessionStorage.removeItem(PENDING_KEY);

type Data = { basket: Basket; quote: BasketQuote; promoCode: string | null; addresses: SavedAddress[] };
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "empty" }
  | { kind: "blocked" }
  | { kind: "ready"; data: Data }
  | { kind: "placed"; order: OrderDetail };

type Draft = { address: string; metro: string; note: string };
type Errors = Partial<Record<keyof Draft, string>>;

export function CheckoutView() {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [choice, setChoice] = useState<string>("new");
  const [draft, setDraft] = useState<Draft>({ address: "", metro: "", note: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [uncertain, setUncertain] = useState<Payload | null>(null);
  const [sending, setSending] = useState(false);

  const data = state.kind === "ready" ? state.data : null;
  const products = useBasketProducts(data?.basket.items.map((line) => line.productId) ?? []);

  const load = useCallback(async (notice?: string) => {
    try {
      const [basket, addresses] = await Promise.all([
        apiFetch<Basket>("/api/basket"),
        apiFetch<SavedAddress[]>("/api/accounts/addresses"),
      ]);
      if (basket.items.length === 0) return setState({ kind: "empty" });

      let promoCode = storedPromo();
      let result = await quoteBasket(promoCode);
      if (result.kind === "promo-unavailable") {
        storePromo(null);
        notice = `“${promoCode}” promo kodu artıq tətbiq olunmur və çıxarıldı. Məbləği yoxla.`;
        promoCode = null;
        result = await quoteBasket(null);
      }
      if (result.kind !== "ok") return setState({ kind: "blocked" });

      setState({ kind: "ready", data: { basket, quote: result.quote, promoCode, addresses } });
      setChoice((current) => addresses.some((entry) => entry.id === current) ? current : addresses[0]?.id ?? "new");
      setAlert(notice ?? null);
    } catch (error) {
      if (error instanceof ApiRequestError && error.detail.status === 401) {
        router.replace("/giris?next=%2Fsifaris");
        return;
      }
      setState({ kind: "error", message: describeError(error) });
    }
  }, [router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUncertain(readPending());
    void load();
  }, [load]);

  async function send(payload: Payload) {
    setSending(true);
    setAlert(null);
    writePending(payload);
    try {
      const order = await apiFetch<OrderDetail>("/api/basket/checkout", { method: "POST", body: JSON.stringify(payload) });
      writePending(null);
      storePromo(null);
      setUncertain(null);
      window.dispatchEvent(new Event(BASKET_EVENT));
      setState({ kind: "placed", order });
      window.scrollTo({ top: 0 });
    } catch (error) {
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      if (status === null || status >= 500 || status === 429) {
        // No clear answer: the order may exist. Keep the exact request so a retry cannot create a second one.
        setUncertain(payload);
        return;
      }
      // A definite refusal: nothing was created, so the next attempt starts fresh.
      writePending(null);
      setUncertain(null);
      if (status === 401) return router.replace("/giris?next=%2Fsifaris");
      const code = error instanceof ApiRequestError ? error.detail.code : null;
      if (code === "promo-unavailable") {
        storePromo(null);
        await load("Promo kodun şərtləri bu arada dəyişdi və kod çıxarıldı. Yeni məbləği yoxla və yenidən təsdiqlə.");
      } else if (status === 404) {
        await load("Seçdiyin ünvan silinib. Başqa ünvan seç və ya yenisini yaz.");
      } else if (status === 409) {
        await load("Səbətdə və ya stokda dəyişiklik oldu. Yenilənmiş səbəti yoxla və yenidən təsdiqlə.");
      } else {
        setAlert("Sifariş qəbul olunmadı. Ünvan sahələrini yoxla.");
      }
    } finally {
      setSending(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!data || sending) return;
    const note = draft.note.trim() || null;
    if (note && note.length > 500) {
      setErrors({ note: "Qeyd ən çox 500 simvol ola bilər." });
      requestAnimationFrame(() => document.querySelector<HTMLElement>(".checkout-steps [aria-invalid]")?.focus());
      return;
    }

    const base = { requestId: crypto.randomUUID(), version: data.basket.version, promoCode: data.promoCode, note };
    if (choice !== "new") {
      setErrors({});
      return void send({ ...base, savedAddressId: choice });
    }

    const found: Errors = {};
    if (!draft.address.trim()) found.address = "Küçə, bina və mənzili yaz.";
    else if (draft.address.trim().length > 400) found.address = "Ünvan ən çox 400 simvol ola bilər.";
    if (draft.metro.trim().length > 100) found.metro = "Metro adı ən çox 100 simvol ola bilər.";
    setErrors(found);
    if (Object.keys(found).length > 0) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>(".checkout-steps [aria-invalid]")?.focus());
      return;
    }
    void send({ ...base, address: draft.address.trim(), metro: draft.metro.trim() || null });
  }

  if (state.kind === "loading") {
    return (
      <div className="basket-layout" aria-busy="true">
        <div className="skeleton" style={{ height: 360 }} />
        <div className="skeleton" style={{ height: 320 }} />
      </div>
    );
  }

  if (state.kind === "placed") return <OrderPlaced order={state.order} />;

  if (uncertain) {
    return (
      <div className="state state--error" role="alert">
        <h2>Cavab gəlmədi</h2>
        <p>
          Bağlantı kəsildi və sifarişin qəbul olunub-olunmadığını bilmirik. Yenidən göndər: sifariş artıq qəbul olunubsa,
          ikinci dəfə yaradılmayacaq, sadəcə onu göstərəcəyik.
        </p>
        <div className="status-page__actions">
          <button type="button" className="button button--navy" disabled={sending} onClick={() => send(uncertain)}>
            {sending ? "Göndərilir…" : "Yenidən göndər"}
          </button>
          <Link href="/hesab/sifarisler" className="button button--ghost">Sifarişlərimə bax</Link>
        </div>
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="state state--error" role="alert">
        <h2>Sifariş səhifəsi yüklənmədi</h2>
        <p>{state.message}</p>
        <button type="button" className="button button--navy" onClick={() => load()}>Yenidən yoxla</button>
      </div>
    );
  }

  if (state.kind === "empty" || state.kind === "blocked") {
    return (
      <div className="state">
        <h2>{state.kind === "empty" ? "Səbət boşdur" : "Səbətdə düzəliş lazımdır"}</h2>
        <p>{state.kind === "empty"
          ? "Sifariş vermək üçün əvvəlcə səbətə məhsul əlavə et."
          : "Səbətdəki bəzi məhsullar stokda qalmayıb və ya satışdan çıxıb. Səbətə qayıdıb onları düzəlt."}</p>
        <Link href={state.kind === "empty" ? "/mehsullar" : "/sebet"} className="button button--navy">
          {state.kind === "empty" ? "Məhsullara bax" : "Səbətə qayıt"}
        </Link>
      </div>
    );
  }

  const { basket, quote, addresses } = state.data;
  const savedNote = addresses.find((entry) => entry.id === choice)?.note;

  return (
    <form className="basket-layout" onSubmit={submit} noValidate>
      <div className="checkout-steps">
        {alert && <p className="acct-note acct-note--wait" role="alert">{alert}</p>}

        <fieldset className="checkout-card">
          <legend className="checkout-card__title">Çatdırılma ünvanı</legend>
          <div className="address-options">
            {addresses.map((entry) => (
              <label key={entry.id} className="address-option">
                <input type="radio" name="address" value={entry.id} checked={choice === entry.id} onChange={() => setChoice(entry.id)} />
                <span className="address-option__body">
                  <span className="address-option__label"><PinIcon /> {entry.label}</span>
                  <span>{entry.address}</span>
                  {entry.metro && <span className="address-option__meta">Metro: {entry.metro}</span>}
                </span>
              </label>
            ))}
            <label className="address-option address-option--new">
              <input type="radio" name="address" value="new" checked={choice === "new"} onChange={() => setChoice("new")} />
              <span className="address-option__body">
                <span className="address-option__label"><PlusIcon /> {addresses.length ? "Başqa ünvan" : "Ünvanı yaz"}</span>
              </span>
            </label>
          </div>

          {choice === "new" && (
            <div className="checkout-fields">
              <TextAreaField label="Ünvan" placeholder="Küçə, bina, mənzil, mərtəbə" value={draft.address} error={errors.address}
                maxLength={400} autoComplete="street-address"
                onChange={(event) => { setDraft({ ...draft, address: event.target.value }); setErrors({ ...errors, address: undefined }); }} />
              <Field label="Yaxın metro" hint="İstəyə bağlı" list="checkout-metro" value={draft.metro} error={errors.metro} maxLength={100}
                onChange={(event) => setDraft({ ...draft, metro: event.target.value })} />
              <datalist id="checkout-metro">{metroStations.map((station) => <option key={station} value={station} />)}</datalist>
              <p className="checkout-card__hint">Ünvanları <Link href="/hesab/unvanlar" className="text-link">Hesabım</Link> bölməsində saxlaya bilərsən.</p>
            </div>
          )}

          <TextAreaField label="Kuryer üçün qeyd" rows={2} maxLength={500} error={errors.note}
            hint={savedNote ? "Boş qalsa, ünvanda saxladığın qeyd göndəriləcək." : "İstəyə bağlı. Məsələn, giriş kodu və ya zəng vaxtı."}
            placeholder={savedNote ?? ""} value={draft.note}
            onChange={(event) => { setDraft({ ...draft, note: event.target.value }); setErrors({ ...errors, note: undefined }); }} />
        </fieldset>

        <fieldset className="checkout-card">
          <legend className="checkout-card__title">Ödəniş</legend>
          <label className="address-option">
            <input type="radio" name="payment" value="cash" checked readOnly />
            <span className="address-option__body">
              <span className="address-option__label">Nağd ödəniş</span>
              <span>Məhsulu təhvil alanda kuryerə nağd ödəyirsən. Kart məlumatı soruşmuruq.</span>
            </span>
          </label>
        </fieldset>
      </div>

      <aside className="basket-summary" aria-label="Sifariş xülasəsi">
        <h2 className="basket-summary__title">Sifarişin</h2>
        <ul className="checkout-items">
          {quote.items.map((line) => (
            <li key={line.productId}>
              <LineThumb product={products[line.productId]} />
              <span className="checkout-items__name">
                {line.name}
                <span>{line.quantity} əd.</span>
              </span>
              <span className="price">{line.lineTotalMinor !== null ? formatPrice(line.lineTotalMinor) : "–"}</span>
            </li>
          ))}
        </ul>
        <PriceSummary subtotal={quote.subtotalMinor} discount={quote.discountMinor} total={quote.totalMinor}
          discountLabel={quote.promotionTitle ?? state.data.promoCode} />
        <button type="submit" className="button button--signal button--block" disabled={sending}>
          {sending ? "Göndərilir…" : `Sifarişi təsdiqlə · ${formatPrice(quote.totalMinor)}`}
        </button>
        <p className="basket-summary__hint">
          Təsdiqdən sonra məhsulları sənin üçün ayırırıq və zəng edib çatdırılmanı razılaşdırırıq. <Link href="/sebet" className="text-link">Səbətə qayıt</Link>
        </p>
      </aside>
    </form>
  );
}

function OrderPlaced({ order }: { order: OrderDetail }) {
  return (
    <div className="state order-placed" role="status">
      <h2>Sifarişin qəbul olundu</h2>
      <p>
        Sifariş <strong>#{orderNumber(order.id)}</strong>, yekun <strong className="price">{formatPrice(order.totalMinor)}</strong>.
        Məhsulları sənin üçün ayırdıq. Tezliklə zəng edib çatdırılmanı razılaşdıracağıq, ödəniş təhvildə nağd olacaq.
      </p>
      <div className="status-page__actions">
        <Link href={`/hesab/sifarisler/${order.id}`} className="button button--navy">Sifarişə bax</Link>
        <Link href="/mehsullar" className="button button--ghost">Alış-verişə davam et</Link>
      </div>
    </div>
  );
}
