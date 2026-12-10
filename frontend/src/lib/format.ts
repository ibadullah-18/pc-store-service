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

/*
 * Dates are written by hand for the same reason as prices: without az-AZ data
 * Intl prints "2026 M12 10". Intl is used only to read the Baku wall clock,
 * through a numeric en-US format that every runtime ships.
 */
const months = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avqust", "sentyabr", "oktyabr", "noyabr", "dekabr"];

const bakuClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Baku",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/**
 * The API stores UTC but returns some timestamps without a zone ("2026-12-10T17:11:16"),
 * which browsers would read as local time. A value without a zone is UTC.
 */
export function parseUtc(iso: string) {
  return new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso) ? iso : `${iso}Z`);
}

function bakuParts(iso: string) {
  const parts = Object.fromEntries(bakuClock.formatToParts(parseUtc(iso)).map((part) => [part.type, part.value]));
  return { year: parts.year, month: months[Number(parts.month) - 1], day: Number(parts.day), hour: parts.hour, minute: parts.minute };
}

/** e.g. "10 dekabr 2026, 14:05" in Baku time. */
export function formatBakuDateTime(iso: string) {
  const { year, month, day, hour, minute } = bakuParts(iso);
  return `${day} ${month} ${year}, ${hour}:${minute}`;
}

/** e.g. "10 dekabr 2026" in Baku time. */
export function formatBakuDate(iso: string) {
  const { year, month, day } = bakuParts(iso);
  return `${day} ${month} ${year}`;
}

/** Builds a wa.me link from a stored number; returns null when none is configured. */
export function whatsAppLink(number: string | null | undefined, text?: string) {
  const digits = number?.replace(/\D/g, "");
  if (!digits) return null;
  const url = new URL(`https://wa.me/${digits}`);
  if (text) url.searchParams.set("text", text);
  return url.toString();
}
