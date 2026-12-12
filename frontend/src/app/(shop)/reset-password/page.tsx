import type { Metadata } from "next";
import { AuthPage } from "@/components/account/auth-page";
import { ResetPasswordForm } from "@/components/account/reset-password-form";

// The link carries a token: keep this page out of search and referrers.
export const metadata: Metadata = { title: "Yeni parol", robots: { index: false }, referrer: "no-referrer" };

export default function ResetPasswordPage() {
  return <AuthPage aside={false}><ResetPasswordForm /></AuthPage>;
}
