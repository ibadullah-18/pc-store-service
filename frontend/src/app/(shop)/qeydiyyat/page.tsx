import type { Metadata } from "next";
import { Suspense } from "react";
import { getBranding } from "@/lib/api/server";
import { AuthPage } from "@/components/account/auth-page";
import { RegisterForm } from "@/components/account/register-form";

export async function generateMetadata(): Promise<Metadata> {
  const { storeName } = await getBranding();
  return { title: "Qeydiyyat", description: `${storeName} hesabı yarat: sifariş ver, təmirə müraciət et, statusu izlə.`, robots: { index: false } };
}

export default function RegisterPage() {
  return (
    <AuthPage>
      <Suspense fallback={<div className="auth-card auth-card--loading" aria-hidden="true" />}>
        <RegisterForm />
      </Suspense>
    </AuthPage>
  );
}
