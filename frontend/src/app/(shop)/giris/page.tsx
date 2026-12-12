import type { Metadata } from "next";
import { Suspense } from "react";
import { getBranding } from "@/lib/api/server";
import { AuthPage } from "@/components/account/auth-page";
import { LoginForm } from "@/components/account/login-form";

export async function generateMetadata(): Promise<Metadata> {
  const { storeName } = await getBranding();
  return { title: "Giriş", description: `${storeName} hesabına daxil ol: sifarişləri, təmir müraciətlərini və ünvanları izlə.`, robots: { index: false } };
}

export default function LoginPage() {
  return (
    <AuthPage>
      <Suspense fallback={<div className="auth-card auth-card--loading" aria-hidden="true" />}>
        <LoginForm />
      </Suspense>
    </AuthPage>
  );
}
