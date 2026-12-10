/** Shapes returned by the customer account API (/api/accounts/*, /api/orders, /api/repairs). */

export type SavedAddress = {
  id: string;
  label: string;
  address: string;
  metro: string | null;
  note: string | null;
};

export type DeviceType = "laptop" | "desktop";

export type DeviceDetails = {
  type: DeviceType;
  model: string;
  brand: string | null;
  cpu: string | null;
  ram: string | null;
  gpu: string | null;
  motherboard: string | null;
  storage: string | null;
};

export type CustomerDevice = {
  id: string;
  createdUtc: string;
  details: DeviceDetails;
  imageUrl: string | null;
};

export type OrderStatus = "pending" | "confirmed" | "shipped" | "delivered" | "cancelled" | "expired";
export type PaymentStatus = "pending" | "received" | "not-required";

export type OrderSummary = {
  id: string;
  status: OrderStatus;
  totalMinor: number;
  createdUtc: string;
  updatedUtc: string;
  paymentStatus: PaymentStatus;
};

export type OrderLine = {
  productId: string;
  sku: string;
  name: string;
  unitPriceMinor: number;
  quantity: number;
};

export type OrderDetail = OrderSummary & {
  address: string;
  metro: string | null;
  note: string | null;
  subtotalMinor: number;
  discountMinor: number;
  promotionTitle: string | null;
  promoCode: string | null;
  reservationExpiresUtc: string | null;
  cashReceivedUtc: string | null;
  items: OrderLine[];
  timeline: { status: OrderStatus; changedUtc: string }[];
};

export type RepairStatus = "submitted" | "in-review" | "in-progress" | "resolved" | "cancelled";

export type RepairSummary = {
  id: string;
  status: RepairStatus;
  createdUtc: string;
  updatedUtc: string;
};

export type RepairMessage = { role: "user" | "assistant"; text: string; createdUtc: string };

export type RepairDetail = RepairSummary & {
  deviceId: string | null;
  problem: string;
  device: DeviceDetails;
  messages: RepairMessage[];
  handedOffUtc: string | null;
};

/** The backend keeps at most this many chat messages (questions and answers) per request. */
export const REPAIR_CHAT_LIMIT = 20;

/** Tone drives the status pill colour: live work, finished, stopped. */
export type Tone = "wait" | "live" | "done" | "stop";

export const orderStatus: Record<OrderStatus, { label: string; tone: Tone; hint: string }> = {
  pending: { label: "Təsdiq gözləyir", tone: "wait", hint: "Sifarişi aldıq, məhsulları sənin üçün ayırmışıq. Tezliklə zəng edib təsdiqləyəcəyik." },
  confirmed: { label: "Təsdiqləndi", tone: "live", hint: "Sifariş təsdiqləndi və hazırlanır." },
  shipped: { label: "Yoldadır", tone: "live", hint: "Kuryer yoldadır. Ödənişi təhvil alanda nağd edirsən." },
  delivered: { label: "Təhvil verildi", tone: "done", hint: "Sifariş sənə çatdı." },
  cancelled: { label: "Ləğv edildi", tone: "stop", hint: "Bu sifariş ləğv edilib." },
  expired: { label: "Rezerv bitdi", tone: "stop", hint: "Sifariş vaxtında təsdiqlənmədiyi üçün məhsulların rezervi bitdi və sifariş bağlandı. Yenidən sifariş verə bilərsən." },
};

export const paymentStatus: Record<PaymentStatus, string> = {
  pending: "Nağd, təhvildə ödənəcək",
  received: "Ödənildi",
  "not-required": "Ödəniş tələb olunmur",
};

export const repairStatus: Record<RepairStatus, { label: string; tone: Tone; hint: string }> = {
  submitted: { label: "Göndərildi", tone: "wait", hint: "Müraciəti aldıq. Köməkçi ilə problemi dəqiqləşdirə və ya birbaşa ustaya yönləndirə bilərsən." },
  "in-review": { label: "Baxılır", tone: "live", hint: "Usta müraciətə baxır. Tezliklə səninlə əlaqə saxlayacaq." },
  "in-progress": { label: "Təmirdədir", tone: "live", hint: "Cihaz təmirdədir. Hazır olanda xəbər verəcəyik." },
  resolved: { label: "Hazırdır", tone: "done", hint: "Təmir başa çatdı. Təhvil vaxtını razılaşdırmaq üçün səninlə əlaqə saxlayacağıq." },
  cancelled: { label: "Ləğv edildi", tone: "stop", hint: "Bu müraciət ləğv edilib." },
};

/** Orders still moving towards the customer. */
export const isActiveOrder = (status: OrderStatus) => status === "pending" || status === "confirmed" || status === "shipped";

/** Short, readable order number from the GUID, e.g. "A1B2C3". */
export const orderNumber = (id: string) => id.replace(/-/g, "").slice(0, 6).toUpperCase();

export function deviceTitle(details: DeviceDetails) {
  return details.type === "laptop" && details.brand ? `${details.brand} ${details.model}` : details.model;
}

/** The known parts of a device, in the order a technician reads them. */
export function deviceSpecs(details: DeviceDetails) {
  return [
    ["Prosessor", details.cpu],
    ["RAM", details.ram],
    ["Videokart", details.gpu],
    ["Ana plata", details.motherboard],
    ["Yaddaş", details.storage],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));
}

/** Baku metro stations, offered as suggestions; the field still accepts any text. */
export const metroStations = [
  "İçərişəhər", "Sahil", "28 May", "Cəfər Cabbarlı", "Gənclik", "Nəriman Nərimanov", "Bakmil", "Ulduz",
  "Koroğlu", "Qara Qarayev", "Neftçilər", "Xalqlar Dostluğu", "Əhmədli", "Həzi Aslanov", "Xətai",
  "Nizami", "Elmlər Akademiyası", "İnşaatçılar", "20 Yanvar", "Memar Əcəmi", "Nəsimi",
  "Azadlıq prospekti", "Dərnəgül", "Avtovağzal", "8 Noyabr",
];
