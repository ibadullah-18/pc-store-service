import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage } from "@/components/account/auth-page";
import { LoginForm } from "@/components/account/login-form";

export const metadata: Metadata = {
  title: "Giriş",
  description: "FPS Store hesabına daxil ol: sifarişləri, təmir müraciətlərini və ünvanları izlə.",
  robots: { index: false },
};

export default function LoginPage() {
  return (
    <AuthPage>
      <Suspense fallback={<div className="auth-card auth-card--loading" aria-hidden="true" />}>
        <LoginForm />
      </Suspense>
    </AuthPage>
  );
}
