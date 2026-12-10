"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ApiRequestError, addToBasket, describeError } from "@/lib/api/client";
import { BasketIcon } from "./icons";

type Props = { productId: string; productName: string; inStock: boolean; compact?: boolean };

type State = { kind: "idle" } | { kind: "pending" } | { kind: "added" } | { kind: "error"; message: string };

export function AddToBasket({ productId, productName, inStock, compact }: Props) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const router = useRouter();
  const pathname = usePathname();

  if (!inStock) {
    return (
      <button type="button" className={`button ${compact ? "add-compact" : "button--block"}`} disabled>
        Stokda yoxdur
      </button>
    );
  }

  async function add() {
    setState({ kind: "pending" });
    try {
      await addToBasket(productId);
      setState({ kind: "added" });
      window.dispatchEvent(new Event("basket:changed"));
    } catch (error) {
      if (error instanceof ApiRequestError && error.detail.status === 401) {
        router.push(`/giris?next=${encodeURIComponent(pathname)}`);
        return;
      }
      setState({ kind: "error", message: describeError(error) });
    }
  }

  return (
    <div className={compact ? "add-to-basket add-to-basket--compact" : "add-to-basket"}>
      {state.kind === "added" ? (
        <Link href="/sebet" className={`button button--navy ${compact ? "add-compact" : "button--block"}`}>
          Səbətə keç
        </Link>
      ) : (
        <button
          type="button"
          className={`button button--signal ${compact ? "add-compact" : "button--block"}`}
          onClick={add}
          disabled={state.kind === "pending"}
          aria-label={compact ? `${productName} səbətə əlavə et` : undefined}
        >
          <BasketIcon />
          {state.kind === "pending" ? "Əlavə olunur…" : compact ? "Səbətə" : "Səbətə əlavə et"}
        </button>
      )}
      <p className="add-to-basket__status" role="status">
        {state.kind === "added" && `${productName} səbətə əlavə olundu.`}
        {state.kind === "error" && state.message}
      </p>
    </div>
  );
}
