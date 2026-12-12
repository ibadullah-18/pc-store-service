// DTOs mirror the ASP.NET Core API contracts in backend/KomputerServis.Api.
// Money is always minor units (qəpik). Dates are UTC ISO strings.

export type ProductCategory = "computer" | "accessory" | "component";

export type ProductDetail = { label: string; value: string };
export type ProductMedia = { type: "image" | "video"; url: string; alt: string | null };
export type ProductFilterValue = { key: string; value: string };

export type Product = {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory;
  description: string | null;
  priceMinor: number;
  stock: number;
  published: boolean;
  version: number;
  brand: string | null;
  currency: "AZN";
  stockRemainingAlert: number | null;
  details: ProductDetail[] | null;
  media: ProductMedia[] | null;
  filters: ProductFilterValue[] | null;
};

export type ProductPage = {
  items: Product[];
  page: number;
  pageSize: number;
  hasMore: boolean;
};

export type Brand = { slug: string; name: string; enabled: boolean };
export type CatalogFilter = { key: string; name: string; enabled: boolean; values: string[] };

export type StoreSettings = {
  storeName: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  whatsAppNumber: string | null;
};

export type FooterLink = { label: string; url: string };
export type StoreFooter = {
  phones: string[] | null;
  socialLinks: FooterLink[] | null;
  links: FooterLink[] | null;
  email: string | null;
  address: string | null;
};

export type StoreBanner = {
  id: string;
  title: string;
  imageUrl: string;
  linkUrl: string | null;
  startsUtc: string;
  endsUtc: string;
  enabled: boolean;
  sortOrder: number;
  width: number | null;
  height: number | null;
  imageFit: "cover" | "contain";
  focalX: number;
  focalY: number;
  buttonLabel: string | null;
  buttonLinkUrl: string | null;
  promotionId: string | null;
};

export type SitePageSummary = { slug: string; title: string; published: boolean };
export type SitePage = SitePageSummary & { body: string; updatedUtc: string };

export type BasketLine = {
  productId: string;
  quantity: number;
  name: string | null;
  unitPriceMinor: number | null;
  available: boolean;
  lineTotalMinor: number | null;
};

export type Basket = { version: number; items: BasketLine[]; subtotalMinor: number };

export type PcPartKind = "case" | "motherboard" | "cpu" | "memory" | "storage" | "gpu" | "psu" | "cooler";

export type PcPartSpec = {
  kind: PcPartKind;
  socket: string | null;
  memoryStandard: string | null;
  formFactor: string | null;
  powerWatts: number | null;
  lengthMm: number | null;
  maxGpuLengthMm: number | null;
  supportedFormFactors: string[] | null;
  supportedCpuProductIds: string[] | null;
};

export type PcPart = { id: string; sku: string; name: string; stock: number; priceMinor: number; specification: PcPartSpec | null };
export type PcPartPage = { items: PcPart[]; currency: string; page: number; hasMore: boolean };

export type PcIssue = { code: string; parts: string[] | null };
export type PcBenchmark = {
  id: string; title: string; resolution: string; preset: string; averageFps: number; sourceUrl: string; recordedUtc: string;
};
export type PcCheck = { totalMinor: number; currency: string; canOrder: boolean; issues: PcIssue[]; benchmarks: PcBenchmark[] };
