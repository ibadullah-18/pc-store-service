import { parseUtc } from "./format";

/** GET /api/admin/promotions item. A promotion without a code applies by itself to every basket that qualifies. */
export type Promotion = {
  id: string;
  title: string;
  code: string | null;
  percent: number;
  minimumSubtotalMinor: number;
  uses: number;
  maxUses: number | null;
  startsUtc: string;
  endsUtc: string;
  enabled: boolean;
  version: number;
};

/** Baku has kept UTC+4 all year since 2016, so a fixed offset is exact. */
const BAKU_OFFSET_MS = 4 * 60 * 60 * 1000;

/** UTC ISO to the value a datetime-local input shows, in Baku time. */
export function toBakuInput(iso: string) {
  return new Date(parseUtc(iso).getTime() + BAKU_OFFSET_MS).toISOString().slice(0, 16);
}

/** A datetime-local value typed in Baku time to an ISO instant with offset; null when incomplete. */
export function fromBakuInput(value: string) {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? `${value}:00+04:00` : null;
}

/** The input value for now (rounded down to the minute) plus some days, in Baku time. */
export function bakuInputFromNow(days = 0) {
  return toBakuInput(new Date(Date.now() + days * 86_400_000).toISOString());
}

export type Schedule = { label: string; tone: "done" | "wait" | "stop" | "live" };

/** Where a dated, switchable item stands right now. */
export function scheduleState(item: { enabled: boolean; startsUtc: string; endsUtc: string }, exhausted = false): Schedule {
  const now = Date.now();
  if (!item.enabled) return { label: "Deaktiv", tone: "stop" };
  if (parseUtc(item.endsUtc).getTime() <= now) return { label: "Bitib", tone: "stop" };
  if (exhausted) return { label: "Limit dolub", tone: "stop" };
  if (parseUtc(item.startsUtc).getTime() > now) return { label: "Planlaşdırılıb", tone: "live" };
  return { label: "Aktiv", tone: "done" };
}

/** A link a banner may use: an https URL or a path inside the store. */
export function isBannerLink(value: string) {
  const text = value.trim();
  if (text.startsWith("/")) return !text.startsWith("//") && !text.includes("\\") && !/[\u0000-\u001f]/.test(text);
  try {
    const url = new URL(text);
    return url.protocol === "https:" && !url.username && !url.password && url.hostname.length > 0 && !text.includes("\\");
  } catch {
    return false;
  }
}
