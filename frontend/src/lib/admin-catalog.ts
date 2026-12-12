import type { PcPartKind, PcPartSpec, Product, ProductCategory } from "./api/types";

/** GET /api/admin/catalog/products/{id}: the shop view plus the stored PC build specification. */
export type AdminProduct = Product & { pcSpec?: PcPartSpec | null };

export type AdminProductPage = { items: Product[]; page: number; pageSize: number; hasMore: boolean };

/** Same rule as the backend's catalog slug: lowercase words joined by single hyphens. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SKU_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

const letters: Record<string, string> = { ə: "e", ı: "i", ö: "o", ü: "u", ğ: "g", ş: "s", ç: "c", i̇: "i" };

/** A slug suggestion from a display name, transliterating Azerbaijani letters. */
export function slugify(name: string) {
  return name.toLocaleLowerCase("az").replace(/[əıöüğşç]|i̇/g, (char) => letters[char] ?? char)
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
}

/** "1 234,50" or "1234.5" to qəpik; null when it is not a positive amount. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const minor = Math.round(Number(clean) * 100);
  return minor > 0 && minor <= 2_147_483_647 ? minor : null;
}

export const amountText = (minor: number) => (minor / 100).toFixed(2).replace(".", ",");

/** True for an absolute https URL without credentials, as the backend requires for media and sources. */
export function isHttpsUrl(text: string) {
  try {
    const url = new URL(text.trim());
    return url.protocol === "https:" && !url.username && !url.password && url.hostname.length > 0 && !text.includes("\\");
  } catch {
    return false;
  }
}

export const categoryOptions: { value: ProductCategory; label: string }[] = [
  { value: "computer", label: "Kompüter" },
  { value: "component", label: "Ehtiyat hissəsi" },
  { value: "accessory", label: "Aksesuar" },
];

/** Which specification fields each part kind uses, and which of them the backend requires. */
export const specFields: Record<PcPartKind, { field: SpecField; required: boolean }[]> = {
  cpu: [{ field: "socket", required: true }, { field: "powerWatts", required: true }],
  motherboard: [
    { field: "socket", required: true }, { field: "memoryStandard", required: true },
    { field: "formFactor", required: true }, { field: "supportedCpuProductIds", required: false },
  ],
  memory: [{ field: "memoryStandard", required: true }],
  gpu: [{ field: "powerWatts", required: true }, { field: "lengthMm", required: true }],
  psu: [{ field: "powerWatts", required: true }],
  case: [{ field: "maxGpuLengthMm", required: true }, { field: "supportedFormFactors", required: true }],
  cooler: [{ field: "socket", required: true }],
  storage: [],
};

export type SpecField = Exclude<keyof PcPartSpec, "kind">;

export const formFactors = ["ATX", "MATX", "ITX", "E-ATX"];
