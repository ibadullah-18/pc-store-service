import type { Metadata } from "next";
import { AuthPage } from "@/components/account/auth-page";
import { GoogleProfileForm } from "@/components/account/google-profile-form";

export const metadata: Metadata = { title: "Profili tamamla", robots: { index: false } };

export default function GoogleProfilePage() {
  return (
    <AuthPage>
      <GoogleProfileForm />
    </AuthPage>
  );
}
