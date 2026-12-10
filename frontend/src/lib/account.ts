/** Customer profile as returned by GET /api/accounts/me. */
export type AccountProfile = {
  email: string;
  firstName: string;
  lastName: string;
  gender: string;
  age: number;
  phoneNumber: string | null;
};

/** Fired on window whenever the customer signs in or out, so the navbar can refresh. */
export const ACCOUNT_EVENT = "account:changed";

/** Where to send the customer after a Google round trip (the redirect cannot carry it). */
export const AFTER_LOGIN_KEY = "fps-store:after-login";

/**
 * Accepts only same-site paths for the post-login redirect, so a crafted
 * `?next=` link cannot send the customer to another site.
 */
export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/";
  if (value.startsWith("/giris")) return "/";
  return value;
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Mirrors the backend's phone rule: local 0XX numbers become +994, anything else must be E.164. */
export function normalizePhone(value: string): string | null {
  if (!value.trim() || value.length > 40 || !/^\s*\+?[0-9 ()-]+\s*$/.test(value)) return null;
  let number = value.replace(/[^0-9+]/g, "");
  if (number.length === 10 && number.startsWith("0")) number = `+994${number.slice(1)}`;
  if (number.startsWith("+994") && number.length !== 13) return null;
  return /^\+[1-9][0-9]{7,14}$/.test(number) ? number : null;
}
