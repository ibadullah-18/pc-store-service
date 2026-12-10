import type { Product, ProductCategory } from "./api/types";

export const categories: { id: ProductCategory; label: string; singular: string; blurb: string }[] = [
  { id: "computer", label: "Kompüterlər", singular: "Kompüter", blurb: "Hazır yığılmış oyun və iş kompüterləri" },
  { id: "component", label: "Ehtiyat hissələri", singular: "Ehtiyat hissəsi", blurb: "Prosessor, yaddaş, SSD, videokart və digərləri" },
  { id: "accessory", label: "Aksesuarlar", singular: "Aksesuar", blurb: "Siçan, klaviatura, qulaqlıq və monitor" },
];

export function categoryLabel(id: string) {
  return categories.find((item) => item.id === id)?.singular ?? "Məhsul";
}

export function isCategory(value: string | undefined): value is ProductCategory {
  return categories.some((item) => item.id === value);
}

/** Visual kinds used for neutral product illustrations when no photo exists. */
export type ProductKind =
  | "desktop" | "laptop" | "cpu" | "gpu" | "ram" | "storage" | "motherboard" | "psu" | "cooler" | "case"
  | "mouse" | "keyboard" | "headset" | "monitor" | "component" | "accessory";

const rules: [ProductKind, RegExp][] = [
  ["laptop", /noutbuk|laptop|notebook|macbook|thinkpad|vivobook|ideapad/i],
  ["gpu", /videokart|rtx|gtx|geforce|radeon|\brx ?\d{3,4}|arc a\d/i],
  ["cpu", /prosessor|ryzen|core i\d|core ultra|intel core|\bcpu\b|threadripper/i],
  ["ram", /ddr\d|\bram\b|yaddaş dəsti|vengeance|fury beast|trident/i],
  ["storage", /ssd|nvme|\bhdd\b|sərt disk|m\.2/i],
  ["motherboard", /ana plata|motherboard|\b[abxzh]\d{3}[a-z]?\b/i],
  ["psu", /qida bloku|\bpsu\b|power supply|\d{3,4} ?w\b/i],
  ["cooler", /soyuducu|cooler|aio|kuler/i],
  ["case", /kasa|korpus|\bcase\b/i],
  ["mouse", /siçan|mouse|g305|g502|deathadder/i],
  ["keyboard", /klaviatura|keyboard/i],
  ["headset", /qulaqlıq|headset|headphone/i],
  ["monitor", /monitor|ekran/i],
];

export function productKind(product: Pick<Product, "name" | "category" | "description">): ProductKind {
  const text = `${product.name} ${product.description ?? ""}`;
  const match = rules.find(([kind, pattern]) => pattern.test(text) && fits(kind, product.category));
  if (match) return match[0];
  if (product.category === "computer") return "desktop";
  return product.category === "accessory" ? "accessory" : "component";
}

function fits(kind: ProductKind, category: string) {
  if (category === "computer") return kind === "laptop";
  if (category === "accessory") return ["mouse", "keyboard", "headset", "monitor"].includes(kind);
  return !["laptop", "mouse", "keyboard", "headset", "monitor"].includes(kind);
}

export function stockText(product: Pick<Product, "stock" | "stockRemainingAlert">) {
  if (product.stock <= 0) return { text: "Stokda yoxdur", tone: "out" as const };
  if (product.stockRemainingAlert) return { text: `${product.stockRemainingAlert} ədəd qalıb`, tone: "low" as const };
  return { text: "Stokda var", tone: "ok" as const };
}

/** Catalog state that lives in the URL so a result can be shared. */
export type CatalogParams = {
  category?: ProductCategory;
  q?: string;
  brand?: string;
  filters: string[];
  page: number;
};

type RawParams = { [key: string]: string | string[] | undefined };

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export function parseCatalogParams(raw: RawParams): CatalogParams {
  const category = first(raw.kateqoriya);
  const q = first(raw.q)?.trim().slice(0, 100);
  const brand = first(raw.marka)?.trim();
  const filterValues = raw.filtr === undefined ? [] : Array.isArray(raw.filtr) ? raw.filtr : [raw.filtr];
  const page = Number.parseInt(first(raw.sehife) ?? "1", 10);
  return {
    category: isCategory(category) ? category : undefined,
    q: q || undefined,
    brand: brand && /^[a-z0-9][a-z0-9-]{0,63}$/.test(brand) ? brand : undefined,
    filters: filterValues.filter((item) => /^[a-z0-9][a-z0-9-]{0,63}:.{1,100}$/.test(item)).slice(0, 10),
    page: Number.isFinite(page) && page > 1 && page <= 10_000 ? page : 1,
  };
}

export function catalogHref(params: Partial<CatalogParams>) {
  const search = new URLSearchParams();
  if (params.category) search.set("kateqoriya", params.category);
  if (params.q) search.set("q", params.q);
  if (params.brand) search.set("marka", params.brand);
  for (const filter of params.filters ?? []) search.append("filtr", filter);
  if (params.page && params.page > 1) search.set("sehife", String(params.page));
  const query = search.toString();
  return query ? `/mehsullar?${query}` : "/mehsullar";
}
