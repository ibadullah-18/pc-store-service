"use client";

import { useState } from "react";
import { AFTER_LOGIN_KEY } from "@/lib/account";
import { GoogleMark } from "../icons";

const START = "/api/accounts/google/start";

/**
 * Starts Google sign-in. A manual-redirect probe first tells a working
 * provider (a redirect to Google) from a disabled one (503), so a disabled
 * provider shows a message here instead of a blank error page.
 */
export function GoogleButton({ next }: { next: string }) {
  const [state, setState] = useState<"idle" | "checking" | "off" | "error">("idle");

  async function start() {
    setState("checking");
    try {
      const probe = await fetch(START, { redirect: "manual", cache: "no-store", credentials: "same-origin" });
      if (probe.type === "opaqueredirect" || (probe.status >= 300 && probe.status < 400)) {
        sessionStorage.setItem(AFTER_LOGIN_KEY, next);
        window.location.assign(START);
        return;
      }
      setState(probe.status === 503 ? "off" : "error");
    } catch {
      setState("error");
    }
  }

  return (
    <div className="google">
      <button type="button" className="button button--block google__button" onClick={start} disabled={state === "checking"}>
        <GoogleMark />
        {state === "checking" ? "Google-a yönləndirilir…" : "Google ilə davam et"}
      </button>
      {state === "off" && (
        <p className="google__note" role="status">Google ilə giriş hələ aktiv deyil. E-poçt və parolla daxil ol.</p>
      )}
      {state === "error" && (
        <p className="google__note" role="status">Google ilə əlaqə qurulmadı. Bir az sonra yenidən cəhd et.</p>
      )}
    </div>
  );
}
