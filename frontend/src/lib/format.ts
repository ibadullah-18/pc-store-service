const money = new Intl.NumberFormat("az-AZ", {
  style: "currency",
  currency: "AZN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Formats qəpik as AZN in the az-AZ locale, e.g. 49990 → "499,90 ₼". */
export function formatPrice(minor: number) {
  return money.format(minor / 100);
}

const bakuDateTime = new Intl.DateTimeFormat("az-AZ", {
  timeZone: "Asia/Baku",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const bakuDate = new Intl.DateTimeFormat("az-AZ", {
  timeZone: "Asia/Baku",
  day: "numeric",
  month: "long",
  year: "numeric",
});

export function formatBakuDateTime(iso: string) {
  return bakuDateTime.format(new Date(iso));
}

export function formatBakuDate(iso: string) {
  return bakuDate.format(new Date(iso));
}

/** Builds a wa.me link from a stored number; returns null when none is configured. */
export function whatsAppLink(number: string | null | undefined, text?: string) {
  const digits = number?.replace(/\D/g, "");
  if (!digits) return null;
  const url = new URL(`https://wa.me/${digits}`);
  if (text) url.searchParams.set("text", text);
  return url.toString();
}
