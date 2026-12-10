"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { apiFetch, ApiRequestError, describeError } from "@/lib/api/client";
import { formatPrice } from "@/lib/format";
import type { Selection } from "@/lib/pc-builder/steps";
import { CloseIcon } from "../icons";

export type OrderDialogHandle = { open: () => void };
type OrderView = { id: string; totalMinor: number };

/** Delivery details for a complete build, sent as one PC-build order. */
export const OrderDialog = forwardRef<OrderDialogHandle, {
  selection: Selection; totalMinor: number; onOrdered: () => void; onConflict: () => void;
}>(function OrderDialog({ selection, totalMinor, onOrdered, onConflict }, ref) {
  const dialog = useRef<HTMLDialogElement>(null);
  const requestId = useRef("");
  const router = useRouter();
  const [state, setState] = useState<{ kind: "form" } | { kind: "sending" } | { kind: "error"; message: string } | { kind: "done"; order: OrderView }>({ kind: "form" });

  useImperativeHandle(ref, () => ({
    open() {
      // One id per attempt, so a retried submit cannot create a second order.
      requestId.current = crypto.randomUUID();
      setState({ kind: "form" });
      dialog.current?.showModal();
    },
  }));

  async function submit(form: FormData) {
    setState({ kind: "sending" });
    const items = Object.values(selection).filter(Boolean).map((part) => ({ productId: part!.id, quantity: 1 }));
    const optional = (value: FormDataEntryValue | null) => (typeof value === "string" && value.trim() ? value.trim() : null);
    try {
      const order = await apiFetch<OrderView>("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          requestId: requestId.current, address: String(form.get("address") ?? "").trim(),
          metro: optional(form.get("metro")), note: optional(form.get("note")), items, isPcBuild: true,
        }),
      });
      setState({ kind: "done", order });
      onOrdered();
    } catch (error) {
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      if (status === 401) {
        router.push(`/giris?next=${encodeURIComponent("/pc-yig")}`);
        return;
      }
      if (status === 409) onConflict();
      setState({
        kind: "error",
        message: status === 409 ? "Hissələrdən birinin stoku və ya qiyməti bu arada dəyişib. Yığım yenidən yoxlanıldı, siyahıya baxın." : describeError(error),
      });
    }
  }

  return (
    <dialog ref={dialog} className="drawer order-sheet" aria-labelledby="order-title">
      <div className="drawer__panel">
        <div className="drawer__head">
          <h2 id="order-title" className="drawer__title">{state.kind === "done" ? "Sifariş qəbul olundu" : "Yığımı sifariş et"}</h2>
          <button type="button" className="icon-button" aria-label="Bağla" onClick={() => dialog.current?.close()}><CloseIcon /></button>
        </div>
        {state.kind === "done"
          ? (
            <div className="order-sheet__done">
              <p>Sifariş nömrəsi <strong className="counter-type">{state.order.id.slice(0, 8).toUpperCase()}</strong>. Hissələr sizin üçün ayrıldı, usta yığımı yoxlayıb sizinlə əlaqə saxlayacaq.</p>
              <p>Ödəniş təhvil zamanı nağd: <strong className="price">{formatPrice(state.order.totalMinor)}</strong></p>
              <Link href="/hesab/sifarisler" className="button button--signal">Sifarişlərimə bax</Link>
            </div>
          )
          : (
            <form className="order-sheet__form" action={submit}>
              <p className="order-sheet__total">Yekun: <strong className="price">{formatPrice(totalMinor)}</strong>. Ödəniş təhvil zamanı nağd.</p>
              <label className="field">
                <span>Çatdırılma ünvanı</span>
                <textarea name="address" required maxLength={400} rows={2} autoComplete="street-address" />
              </label>
              <label className="field">
                <span>Metro stansiyası <em>(istəyə bağlı)</em></span>
                <input name="metro" maxLength={100} />
              </label>
              <label className="field">
                <span>Qeyd <em>(istəyə bağlı)</em></span>
                <textarea name="note" maxLength={500} rows={2} />
              </label>
              {state.kind === "error" && <p className="form-error" role="alert">{state.message}</p>}
              <button type="submit" className="button button--signal button--block" disabled={state.kind === "sending"}>
                {state.kind === "sending" ? "Göndərilir…" : "Sifarişi təsdiqlə"}
              </button>
            </form>
          )}
      </div>
    </dialog>
  );
});
