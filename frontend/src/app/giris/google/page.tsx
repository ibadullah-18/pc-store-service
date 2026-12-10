import type { Metadata } from "next";
import { AuthAside } from "@/components/account/auth-aside";
import { GoogleProfileForm } from "@/components/account/google-profile-form";

export const metadata: Metadata = { title: "Profili tamamla", robots: { index: false } };

export default function GoogleProfilePage() {
  return (
    <div className="auth-page">
      <div className="shell auth-page__grid">
        <GoogleProfileForm />
        <AuthAside />
      </div>
    </div>
  );
}
