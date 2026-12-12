import "server-only";
import { cacheLife } from "next/cache";
import type {
  Brand, CatalogFilter, PcPart, PcPartPage, Product, ProductPage, SitePage, SitePageSummary, StoreBanner, StoreFooter, StoreSettings,
} from "./types";

const apiBase = process.env.STORE_API_URL ?? "http://127.0.0.1:51994";

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number | null };

/**
 * Public, uncached read from the store API. Account, basket, order and admin
 * data never go through here: those calls carry the visitor's session and are
 * made from the browser against the same-origin /api proxy.
 */
async function read<T>(path: string, timeoutMs = 4000): Promise<ApiResult<T>> {
  try {
    const response = await fetch(new URL(path, apiBase), {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return { ok: false, status: response.status };
    return { ok: true, data: (await response.json()) as T };
  } catch {
    return { ok: false, status: null };
  }
}

export type CatalogQuery = {
  category?: string;
  q?: string;
  brand?: string;
  filters?: string[];
  page?: number;
  pageSize?: number;
};

export function listProducts(query: CatalogQuery = {}) {
  const params = new URLSearchParams();
  if (query.category) params.set("category", query.category);
  if (query.q) params.set("q", query.q);
  if (query.brand) params.set("brand", query.brand);
  for (const filter of query.filters ?? []) params.append("filter", filter);
  if (query.page && query.page > 1) params.set("page", String(query.page));
  params.set("pageSize", String(query.pageSize ?? 24));
  return read<ProductPage>(`/api/catalog/products?${params}`);
}

export function getProduct(id: string) {
  return read<Product>(`/api/catalog/products/${encodeURIComponent(id)}`);
}

export const listBrands = () => read<Brand[]>("/api/catalog/brands");
export const listFilters = () => read<CatalogFilter[]>("/api/catalog/filters");
export const getStoreSettings = () => read<StoreSettings>("/api/store/settings");

export const defaultBranding: StoreSettings = { storeName: "FPS Store", logoUrl: null, faviconUrl: null, whatsAppNumber: null };

/**
 * Store name, logo and icon for the page chrome and metadata. Cached for about
 * a minute so every page can render its shell statically; an admin edit shows
 * up on the next refresh after that. Falls back to the built-in brand.
 */
export async function getBranding(): Promise<StoreSettings> {
  "use cache";
  cacheLife("minutes");
  try {
    const response = await fetch(new URL("/api/store/settings", apiBase), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return defaultBranding;
    const settings = (await response.json()) as StoreSettings;
    return { ...settings, storeName: settings.storeName?.trim() || defaultBranding.storeName };
  } catch {
    return defaultBranding;
  }
}
export const getFooter = () => read<StoreFooter>("/api/store/footer");
export const listBanners = () => read<StoreBanner[]>("/api/store/banners");
export const listPages = () => read<SitePageSummary[]>("/api/store/pages");
export const getSitePage = (slug: string) => read<SitePage>(`/api/store/pages/${encodeURIComponent(slug)}`);

/** Every published builder part, across the API's 25-item pages. */
export async function listPcParts(): Promise<ApiResult<PcPart[]>> {
  const parts: PcPart[] = [];
  for (let page = 1; page <= 20; page++) {
    const result = await read<PcPartPage>(`/api/pc-builds/parts?page=${page}`);
    if (!result.ok) return result;
    parts.push(...result.data.items);
    if (!result.data.hasMore) break;
  }
  return { ok: true, data: parts };
}
