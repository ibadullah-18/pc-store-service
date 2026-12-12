import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage } from "@/components/account/auth-page";
import { RegisterForm } from "@/components/account/register-form";

export const metadata: Metadata = {
  title: "Qeydiyyat",
  description: "FPS Store hesabı yarat: sifariş ver, təmirə müraciət et, statusu izlə.",
  robots: { index: false },
};

export default function RegisterPage() {
  return (
    <AuthPage>
      <Suspense fallback={<div className="auth-card auth-card--loading" aria-hidden="true" />}>
        <RegisterForm />
      </Suspense>
    </AuthPage>
  );
}
