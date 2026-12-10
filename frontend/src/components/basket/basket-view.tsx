"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ApiRequestError, apiFetch, describeError } from "@/lib/api/client";
import type { Basket } from "@/lib/api/types";
import { basketChanges, lineCount, quoteBasket, saveBasket, storePromo, storedPromo, type BasketQuote } from "@/lib/basket";
import { BasketIcon, CloseIcon } from "../icons";
import { BasketRow, PriceSummary, useBasketProducts } from "./basket-parts";

type State =
  | { kind: "loading" }
  | { kind: "guest" }
  | { kind: "error"; message: string }
  | { kind: "ready"; basket: Basket };

type Promo = { code: string; quote: BasketQuote } | null;

export function BasketView() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [promo, setPromo] = useState<Promo>(null);
  const [notices, setNotices] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const basket = state.kind === "ready" ? state.basket : null;
  const products = useBasketProducts(basket?.items.map((line) => line.productId) ?? []);

  /** Prices the basket with the saved promo code; drops the code if it no longer applies. */
  const requote = useCallback(async (code: string | null) => {
    if (!code) return setPromo(null);
    try {
      const result = await quoteBasket(code);
      if (result.kind === "ok") setPromo({ code, quote: result.quote });
      else {
        setPromo(null);
        if (result.kind === "promo-unavailable") {
          storePromo(null);
          setNotices((list) => [...list, `“${code}” promo kodu artıq bu səbətə tətbiq olunmur və çıxarıldı.`]);
        }
      }
    } catch {
      setPromo(null);
    }
  }, []);

  const load = useCallback(async (reason?: string) => {
    try {
      const fresh = await apiFetch<Basket>("/api/basket");
      const changes = basketChanges(fresh);
      setNotices([...(reason ? [reason] : []), ...changes]);
      setState({ kind: "ready", basket: fresh });
      await requote(storedPromo());
    } catch (error) {
      if (error instanceof ApiRequestError && error.detail.status === 401) setState({ kind: "guest" });
      else setState({ kind: "error", message: describeError(error) });
    }
  }, [requote]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function change(items: { productId: string; quantity: number }[]) {
    if (!basket) return;
    setBusy(true);
    setNotices([]);
    try {
      const saved = await saveBasket(basket.version, items);
      basketChanges(saved);
      setState({ kind: "ready", basket: saved });
      await requote(promo?.code ?? null);
    } catch (error) {
      if (error instanceof ApiRequestError && error.detail.status === 409) {
        await load("Səbət başqa pəncərədə dəyişib. Son vəziyyəti göstəririk, dəyişikliyi yenidən et.");
      } else {
        setNotices([describeError(error)]);
      }
    } finally {
      setBusy(false);
    }
  }

  if (state.kind === "loading") {
    return (
      <div className="basket-layout" aria-busy="true">
        <div className="basket-lines"><div className="skeleton" style={{ height: 112 }} /><div className="skeleton" style={{ height: 112 }} /></div>
        <div className="skeleton" style={{ height: 280 }} />
      </div>
    );
  }

  if (state.kind === "guest") {
    return (
      <div className="state">
        <h2>Səbətini görmək üçün daxil ol</h2>
        <p>Səbət hesabında saxlanılır, ona görə telefonda və kompüterdə eyni məhsulları görürsən.</p>
        <div className="status-page__actions">
          <Link href="/giris?next=%2Fsebet" className="button button--navy">Daxil ol</Link>
          <Link href="/qeydiyyat?next=%2Fsebet" className="button button--ghost">Hesab yarat</Link>
        </div>
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="state state--error" role="alert">
        <h2>Səbət yüklənmədi</h2>
        <p>{state.message}</p>
        <button type="button" className="button button--navy" onClick={() => load()}>Yenidən yoxla</button>
      </div>
    );
  }

  const lines = state.basket.items;
  if (lines.length === 0) {
    return (
      <div className="state basket-empty">
        <BasketIcon />
        <h2>Səbət boşdur</h2>
        <p>Bəyəndiyin məhsulu səbətə at, ödənişi təhvil alanda nağd edirsən.</p>
        <div className="status-page__actions">
          <Link href="/mehsullar" className="button button--navy">Məhsullara bax</Link>
          <Link href="/pc-yig" className="button button--ghost">Öz PC-ni yığ</Link>
        </div>
      </div>
    );
  }

  const blocked = lines.some((line) => !line.available);
  const items = lines.map((line) => ({ productId: line.productId, quantity: line.quantity }));
  const subtotal = promo?.quote.subtotalMinor ?? state.basket.subtotalMinor;

  return (
    <div className="basket-layout">
      <section aria-label="Səbətdəki məhsullar" className="basket-lines">
        {notices.length > 0 && (
          <div className="basket-notice" role="status">
            <ul>{notices.map((notice) => <li key={notice}>{notice}</li>)}</ul>
          </div>
        )}
        <ul className="basket-list">
          {lines.map((line) => (
            <BasketRow
              key={line.productId}
              line={line}
              product={products[line.productId]}
              busy={busy}
              onQuantity={(quantity) => change(items.map((item) => item.productId === line.productId ? { ...item, quantity } : item))}
              onRemove={() => change(items.filter((item) => item.productId !== line.productId))}
            />
          ))}
        </ul>
      </section>

      <aside className="basket-summary" aria-label="Sifariş xülasəsi">
        <h2 className="basket-summary__title">Xülasə</h2>
        <PromoForm
          applied={promo}
          disabled={busy || blocked}
          onApplied={(code, quote) => { storePromo(code); setPromo({ code, quote }); }}
          onRemoved={() => { storePromo(null); setPromo(null); }}
        />
        <PriceSummary
          subtotal={subtotal}
          discount={promo?.quote.discountMinor ?? 0}
          total={promo?.quote.totalMinor ?? subtotal}
          discountLabel={promo?.quote.promotionTitle}
        />
        {blocked ? (
          <>
            <button type="button" className="button button--block" disabled>Sifarişi rəsmiləşdir</button>
            <p className="basket-summary__hint">Əvvəlcə qırmızı ilə işarələnmiş məhsulları düzəlt.</p>
          </>
        ) : (
          <Link href="/sifaris" className="button button--signal button--block" aria-disabled={busy || undefined}>
            Sifarişi rəsmiləşdir
          </Link>
        )}
        <p className="basket-summary__hint">{lineCount(state.basket)} məhsul. Ödəniş təhvil alanda nağd.</p>
      </aside>
    </div>
  );
}

function PromoForm({ applied, disabled, onApplied, onRemoved }: {
  applied: Promo;
  disabled: boolean;
  onApplied: (code: string, quote: BasketQuote) => void;
  onRemoved: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (applied) {
    return (
      <div className="promo promo--applied">
        <span>
          <strong>{applied.code}</strong> tətbiq olundu
          {applied.quote.promotionTitle && <> · {applied.quote.promotionTitle}</>}
        </span>
        <button type="button" className="icon-button" aria-label="Promo kodu çıxar" onClick={onRemoved}><CloseIcon /></button>
      </div>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = code.trim().toUpperCase();
    if (!value) return setError("Promo kodu yaz.");
    if (value.length > 32) return setError("Promo kod ən çox 32 simvol olur.");
    setPending(true);
    setError(null);
    try {
      const result = await quoteBasket(value);
      if (result.kind === "ok") {
        setCode("");
        onApplied(value, result.quote);
      } else if (result.kind === "promo-unavailable") {
        setError("Bu kod keçərli deyil, vaxtı bitib və ya səbət məbləği şərtə uyğun gəlmir.");
      } else {
        setError("Əvvəlcə səbətdəki problemli məhsulları düzəlt.");
      }
    } catch (failure) {
      setError(describeError(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="promo" onSubmit={submit} noValidate>
      <label htmlFor="promo-code" className="promo__label">Promo kod</label>
      <div className="promo__row">
        <input
          id="promo-code"
          value={code}
          onChange={(event) => { setCode(event.target.value); setError(null); }}
          placeholder="Məsələn, FPS10"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={32}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "promo-error" : undefined}
        />
        <button type="submit" className="button button--navy" disabled={disabled || pending}>
          {pending ? "Yoxlanılır…" : "Tətbiq et"}
        </button>
      </div>
      {error && <p id="promo-error" className="promo__error">{error}</p>}
    </form>
  );
}
