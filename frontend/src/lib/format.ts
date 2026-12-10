/**
 * Formats qəpik as AZN the way az-AZ writes it, e.g. 123456 → "1.234,56 ₼".
 * Written by hand rather than with Intl: some browsers ship without Azerbaijani
 * locale data and fall back to "AZN 1,234.56", which breaks hydration.
 */
export function formatPrice(minor: number) {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(Math.round(minor));
  const whole = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const cents = (abs % 100).toString().padStart(2, "0");
  return `${sign}${whole},${cents} ₼`;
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
