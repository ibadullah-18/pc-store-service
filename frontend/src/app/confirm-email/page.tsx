import type { Metadata } from "next";
import { AuthPage } from "@/components/account/auth-page";
import { ConfirmEmailView } from "@/components/account/confirm-email-view";

// The link carries a token: keep this page out of search and referrers.
export const metadata: Metadata = { title: "E-poçtu təsdiqlə", robots: { index: false }, referrer: "no-referrer" };

export default function ConfirmEmailPage() {
  return <AuthPage aside={false}><ConfirmEmailView /></AuthPage>;
}
