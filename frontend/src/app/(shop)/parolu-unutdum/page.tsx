import type { Metadata } from "next";
import { AuthPage } from "@/components/account/auth-page";
import { ForgotPasswordForm } from "@/components/account/forgot-password-form";

export const metadata: Metadata = { title: "Parolu bərpa et", robots: { index: false } };

export default function ForgotPasswordPage() {
  return <AuthPage aside={false}><ForgotPasswordForm /></AuthPage>;
}
