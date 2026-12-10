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
  if (isAuthPath(value)) return "/";
  return value;
}

/** Sign-in, registration and recovery pages: never a place to return to after signing in. */
const AUTH_PATHS = ["/giris", "/qeydiyyat", "/parolu-unutdum", "/reset-password", "/confirm-email"];

export function isAuthPath(path: string) {
  return AUTH_PATHS.some((prefix) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`));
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

/** The backend's minimum password length (RegistrationEndpoint.MinimumPasswordLength). */
export const MIN_PASSWORD = 12;

/**
 * Reads `#id=…&token=…` from an emailed link, then strips it from the address
 * bar so the token stays out of history, referrers and analytics.
 */
export function takeLinkFragment(): { id: string; token: string } | null {
  const hash = window.location.hash.replace(/^#/, "");
  if (!hash) return null;
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  const params = new URLSearchParams(hash);
  const id = params.get("id");
  const token = params.get("token");
  return id && token ? { id, token } : null;
}

/** Live hint under a new-password field. */
export function passwordHint(password: string) {
  if (!password) return `Ən azı ${MIN_PASSWORD} simvol. Bir neçə sözdən ibarət ifadə yadda daha yaxşı qalır.`;
  return password.length >= MIN_PASSWORD ? "Uzunluq kifayətdir." : `Ən azı ${MIN_PASSWORD} simvol. İndi ${password.length}.`;
}

export function passwordError(password: string) {
  if (!password) return "Parol yaz.";
  if (password.length < MIN_PASSWORD) return `Parol ən azı ${MIN_PASSWORD} simvol olmalıdır.`;
  if (password.length > 128) return "Parol 128 simvoldan uzun ola bilməz.";
  return undefined;
}
