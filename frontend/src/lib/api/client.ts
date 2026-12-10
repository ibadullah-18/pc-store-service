"use client";

import type { Basket } from "./types";

export type ApiError = {
  status: number | null;
  requestId: string | null;
  fieldErrors: Record<string, string[]> | null;
  code: string | null;
};

export class ApiRequestError extends Error {
  constructor(public readonly detail: ApiError) {
    super(`API request failed (${detail.status ?? "network"})`);
  }
}

/**
 * Same-origin call to the store API from the browser. Writes carry the CSRF
 * marker header the backend requires. Responses are never stored in a shared
 * cache because they belong to the signed-in customer.
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  const method = (init.method ?? "GET").toUpperCase();
  if (method !== "GET") headers.set("X-KomputerServis-Request", "1");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  let response: Response;
  try {
    response = await fetch(path, { ...init, headers, cache: "no-store", credentials: "same-origin" });
  } catch {
    throw new ApiRequestError({ status: null, requestId: null, fieldErrors: null, code: null });
  }

  if (!response.ok) {
    let body: { errors?: Record<string, string[]>; code?: string } | null = null;
    try { body = await response.json(); } catch { /* empty error body */ }
    throw new ApiRequestError({
      status: response.status,
      requestId: response.headers.get("X-Request-ID"),
      fieldErrors: body?.errors ?? null,
      code: body?.code ?? null,
    });
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** Human message for an API failure, in the interface's voice. */
export function describeError(error: unknown) {
  const status = error instanceof ApiRequestError ? error.detail.status : null;
  switch (status) {
    case null: return "Serverə qoşulmaq alınmadı. İnternet bağlantısını yoxlayıb yenidən cəhd edin.";
    case 401: return "Davam etmək üçün hesabınıza daxil olun.";
    case 403: return "Bu əməliyyat üçün icazəniz yoxdur.";
    case 404: return "Axtarılan məlumat tapılmadı.";
    case 409: return "Məlumat bu arada dəyişib. Səhifə yeniləndi, yenidən yoxlayın.";
    case 429: return "Çox sayda sorğu göndərildi. Bir dəqiqə gözləyib yenidən cəhd edin.";
    default: return status >= 500 ? "Serverdə xəta baş verdi. Bir az sonra yenidən cəhd edin." : "Sorğu qəbul olunmadı. Məlumatları yoxlayın.";
  }
}

/** Adds a product to the basket, retrying once if another tab changed it first. */
export async function addToBasket(productId: string, quantity = 1) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const basket = await apiFetch<Basket>("/api/basket");
    const items = basket.items.map((line) => ({ productId: line.productId, quantity: line.quantity }));
    const existing = items.find((line) => line.productId === productId);
    if (existing) existing.quantity += quantity;
    else items.push({ productId, quantity });
    try {
      return await apiFetch<Basket>("/api/basket", { method: "PUT", body: JSON.stringify({ version: basket.version, items }) });
    } catch (error) {
      if (!(error instanceof ApiRequestError && error.detail.status === 409) || attempt === 1) throw error;
    }
  }
  throw new Error("unreachable");
}
