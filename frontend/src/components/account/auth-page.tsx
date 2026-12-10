import type { ReactNode } from "react";
import { AuthAside } from "./auth-aside";

/** Dark page frame shared by sign-in, registration and recovery screens. */
export function AuthPage({ children, aside = true }: { children: ReactNode; aside?: boolean }) {
  return (
    <div className="auth-page">
      <div className={aside ? "shell auth-page__grid" : "shell auth-page__grid auth-page__grid--single"}>
        {children}
        {aside && <AuthAside />}
      </div>
    </div>
  );
}
